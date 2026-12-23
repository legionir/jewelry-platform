/**
 * Network context — routeهای Fastify (روابط تجاری و موافقت‌های اشتراک داده).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * tenant isolation: شناسه سازمان همیشه از هدر x-organization-id گرفته می‌شود و
 * هرگز از body؛ بنابراین سازمان نمی‌تواند به‌جای سازمان دیگری درخواست ثبت کند.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { UnauthorizedError } from '../../shared/domain/errors.js';
import { requestRelationship } from '../application/request-relationship.js';
import { acceptRelationshipUseCase } from '../application/accept-relationship.js';
import { rejectRelationshipUseCase } from '../application/reject-relationship.js';
import { revokeRelationshipUseCase } from '../application/revoke-relationship.js';
import { listRelationships } from '../application/list-relationships.js';
import { grantConsentUseCase } from '../application/grant-consent.js';
import { revokeConsentUseCase } from '../application/revoke-consent.js';
import { listConsents } from '../application/list-consents.js';
import { checkAccess } from '../application/check-access.js';
import { listTradeReferencesUseCase } from '../application/trade-references.js';
import { recordTradeReferenceUseCase } from '../application/trade-references.js';
import { transitionTradeReferenceUseCase } from '../application/trade-references.js';
import type { TradeReferenceRepository } from '../application/trade-references.js';
import { TRADE_REFERENCE_STATUSES } from '../domain/trade-reference.js';
import { InMemoryTradeReferenceRepository } from '../infrastructure/trade-reference.repository.js';
import { RELATIONSHIP_TYPES, RELATIONSHIP_STATUSES } from '../domain/relationship.js';
import { CONSENT_SCOPES } from '../domain/consent.js';
import type {
  Clock,
  ConsentRepository,
  IdGenerator,
  RelationshipRepository,
} from '../application/ports.js';

/** وابستگی‌های routeهای network. */
export interface NetworkRoutesDeps {
  relationshipRepository: RelationshipRepository;
  consentRepository: ConsentRepository;
  tradeReferences?: TradeReferenceRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** schema درخواست رابطه. */
const requestRelationshipSchema = z.object({
  toOrganizationId: z.string().min(1),
  type: z.enum(RELATIONSHIP_TYPES),
});

/** schema پارامتر شناسه رابطه. */
const relationshipParamsSchema = z.object({
  id: z.string().min(1),
});

/** schema پارامتر شناسه موافقت. */
const consentParamsSchema = z.object({
  id: z.string().min(1),
});

/** schema فهرست روابط. */
const listRelationshipsQuerySchema = z.object({
  status: z.enum(RELATIONSHIP_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

/** schema صدور موافقت. */
const grantConsentSchema = z.object({
  relationshipId: z.string().min(1),
  consumerOrganizationId: z.string().min(1),
  scope: z.enum(CONSENT_SCOPES),
  expiresAt: z.coerce.date().optional(),
});

/** schema فهرست موافقت‌ها. */
const listConsentsQuerySchema = z.object({
  relationshipId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

/** schema بررسی دسترسی پیش از اشتراک داده. */
const checkAccessSchema = z.object({
  relationshipId: z.string().min(1),
  consumerOrganizationId: z.string().min(1),
  scope: z.enum(CONSENT_SCOPES),
});

/** schema ثبت ارجاع تجاری. */
const recordTradeReferenceSchema = z.object({
  sellerOrganizationId: z.string().min(1),
  buyerOrganizationId: z.string().min(1),
  sourceDocumentType: z.string().min(1).max(64),
  sourceDocumentId: z.string().min(1).max(128),
  counterDocumentRef: z.string().min(1).max(128).nullable().optional(),
  correlationId: z.string().min(1).max(128),
});

/** schema پارامتر شناسه ارجاع تجاری. */
const tradeReferenceParamsSchema = z.object({
  id: z.string().min(1),
});

/** schema گذار وضعیت ارجاع تجاری. */
const transitionTradeReferenceSchema = z.object({
  status: z.enum(TRADE_REFERENCE_STATUSES),
});

/** استخراج شناسه سازمان جاری از هدر (تا P3.10). */
function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('هدر x-organization-id الزامی است.');
  }
  return raw;
}

/** سریال‌سازی رابطه برای پاسخ HTTP. */
function serializeRelationship(relationship: {
  id: string;
  fromOrganizationId: string;
  toOrganizationId: string;
  type: string;
  status: string;
  requestedBy: string | null;
  requestedAt: Date;
  respondedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): Record<string, unknown> {
  return {
    id: relationship.id,
    fromOrganizationId: relationship.fromOrganizationId,
    toOrganizationId: relationship.toOrganizationId,
    type: relationship.type,
    status: relationship.status,
    requestedBy: relationship.requestedBy,
    requestedAt: relationship.requestedAt.toISOString(),
    respondedAt: relationship.respondedAt === null ? null : relationship.respondedAt.toISOString(),
    revokedAt: relationship.revokedAt === null ? null : relationship.revokedAt.toISOString(),
    createdAt: relationship.createdAt.toISOString(),
    updatedAt: relationship.updatedAt.toISOString(),
  };
}

/** سریال‌سازی موافقت برای پاسخ HTTP. */
function serializeConsent(consent: {
  id: string;
  relationshipId: string;
  ownerOrganizationId: string;
  consumerOrganizationId: string;
  scope: string;
  grantedAt: Date;
  revokedAt: Date | null;
  expiresAt: Date | null;
}): Record<string, unknown> {
  return {
    id: consent.id,
    relationshipId: consent.relationshipId,
    ownerOrganizationId: consent.ownerOrganizationId,
    consumerOrganizationId: consent.consumerOrganizationId,
    scope: consent.scope,
    grantedAt: consent.grantedAt.toISOString(),
    revokedAt: consent.revokedAt === null ? null : consent.revokedAt.toISOString(),
    expiresAt: consent.expiresAt === null ? null : consent.expiresAt.toISOString(),
  };
}

/** سریال‌سازی ارجاع تجاری برای پاسخ HTTP. */
function serializeTradeReference(reference: {
  id: string;
  organizationId: string;
  sellerOrganizationId: string;
  buyerOrganizationId: string;
  sourceDocumentType: string;
  sourceDocumentId: string;
  counterDocumentRef: string | null;
  correlationId: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): Record<string, unknown> {
  return {
    id: reference.id,
    organizationId: reference.organizationId,
    sellerOrganizationId: reference.sellerOrganizationId,
    buyerOrganizationId: reference.buyerOrganizationId,
    sourceDocumentType: reference.sourceDocumentType,
    sourceDocumentId: reference.sourceDocumentId,
    counterDocumentRef: reference.counterDocumentRef,
    correlationId: reference.correlationId,
    status: reference.status,
    createdAt: reference.createdAt.toISOString(),
    updatedAt: reference.updatedAt.toISOString(),
  };
}

/** ثبت routeهای network روی instance. */
export function registerNetworkRoutes(
  app: FastifyInstance,
  deps: NetworkRoutesDeps,
): void {
  // POST /network/relationships — درخواست رابطه تجاری.
  app.post('/network/relationships', async (request, reply) => {
    const body = requestRelationshipSchema.parse(request.body);
    const result = await requestRelationship(
      {
        relationshipRepository: deps.relationshipRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        fromOrganizationId: currentOrganizationId(request),
        toOrganizationId: body.toOrganizationId,
        type: body.type,
      },
    );
    const created = await deps.relationshipRepository.findById(result.id);
    return reply
      .status(201)
      .send(created === null ? result : serializeRelationship(created));
  });

  // GET /network/relationships — فهرست روابط سازمان جاری (tenant isolation).
  app.get('/network/relationships', async (request, reply) => {
    const query = listRelationshipsQuerySchema.parse(request.query);
    const result = await listRelationships(
      { relationshipRepository: deps.relationshipRepository },
      {
        organizationId: currentOrganizationId(request),
        ...(query.status !== undefined ? { status: query.status } : {}),
      },
    );
    const page = sliceList(result.items.map((item) => serializeRelationship(item)), query);
    return reply.status(200).send({ items: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore });
  });

  // POST /network/relationships/:id/accept — پذیرش دعوت.
  app.post('/network/relationships/:id/accept', async (request, reply) => {
    const params = relationshipParamsSchema.parse(request.params);
    const result = await acceptRelationshipUseCase(
      { relationshipRepository: deps.relationshipRepository, clock: deps.clock },
      { relationshipId: params.id, organizationId: currentOrganizationId(request) },
    );
    const updated = await deps.relationshipRepository.findById(result.id);
    return reply.status(200).send(updated === null ? result : serializeRelationship(updated));
  });

  // POST /network/relationships/:id/reject — رد دعوت.
  app.post('/network/relationships/:id/reject', async (request, reply) => {
    const params = relationshipParamsSchema.parse(request.params);
    const result = await rejectRelationshipUseCase(
      { relationshipRepository: deps.relationshipRepository, clock: deps.clock },
      { relationshipId: params.id, organizationId: currentOrganizationId(request) },
    );
    const updated = await deps.relationshipRepository.findById(result.id);
    return reply.status(200).send(updated === null ? result : serializeRelationship(updated));
  });

  // POST /network/relationships/:id/revoke — لغو رابطه فعال.
  app.post('/network/relationships/:id/revoke', async (request, reply) => {
    const params = relationshipParamsSchema.parse(request.params);
    const result = await revokeRelationshipUseCase(
      { relationshipRepository: deps.relationshipRepository, clock: deps.clock },
      { relationshipId: params.id, organizationId: currentOrganizationId(request) },
    );
    const updated = await deps.relationshipRepository.findById(result.id);
    return reply.status(200).send(updated === null ? result : serializeRelationship(updated));
  });

  // POST /network/consents — صدور موافقت (فقط مالک داده).
  app.post('/network/consents', async (request, reply) => {
    const body = grantConsentSchema.parse(request.body);
    const result = await grantConsentUseCase(
      {
        relationshipRepository: deps.relationshipRepository,
        consentRepository: deps.consentRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        relationshipId: body.relationshipId,
        ownerOrganizationId: currentOrganizationId(request),
        consumerOrganizationId: body.consumerOrganizationId,
        scope: body.scope,
        ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt } : {}),
      },
    );
    const created = await deps.consentRepository.findById(result.id);
    return reply
      .status(201)
      .send(created === null ? result : serializeConsent(created));
  });

  // GET /network/consents — فهرست موافقت‌های سازمان جاری.
  app.get('/network/consents', async (request, reply) => {
    const query = listConsentsQuerySchema.parse(request.query);
    const result = await listConsents(
      { consentRepository: deps.consentRepository, clock: deps.clock },
      {
        organizationId: currentOrganizationId(request),
        ...(query.relationshipId !== undefined ? { relationshipId: query.relationshipId } : {}),
      },
    );
    const page = sliceList(
      result.items.map((item) => ({
        ...serializeConsent(item.consent),
        active: item.active,
      })),
      query,
    );
    return reply.status(200).send({ items: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore });
  });

  // POST /network/consents/:id/revoke — لغو فوری موافقت.
  app.post('/network/consents/:id/revoke', async (request, reply) => {
    const params = consentParamsSchema.parse(request.params);
    const result = await revokeConsentUseCase(
      { consentRepository: deps.consentRepository, clock: deps.clock },
      { consentId: params.id, organizationId: currentOrganizationId(request) },
    );
    return reply.status(200).send({
      id: result.id,
      relationshipId: result.relationshipId,
      ownerOrganizationId: result.ownerOrganizationId,
      consumerOrganizationId: result.consumerOrganizationId,
      scope: result.scope,
      grantedAt: result.grantedAt.toISOString(),
      revokedAt: result.revokedAt === null ? null : result.revokedAt.toISOString(),
      expiresAt: result.expiresAt === null ? null : result.expiresAt.toISOString(),
      active: result.active,
    });
  });

  // POST /network/access/check — بررسی دسترسی پیش از اشتراک داده.
  app.post('/network/access/check', async (request, reply) => {
    const body = checkAccessSchema.parse(request.body);
    const result = await checkAccess(
      {
        relationshipRepository: deps.relationshipRepository,
        consentRepository: deps.consentRepository,
        clock: deps.clock,
      },
      {
        relationshipId: body.relationshipId,
        consumerOrganizationId: body.consumerOrganizationId,
        scope: body.scope,
      },
    );
    return reply.status(200).send(result);
  });

  // مخزن ارجاع‌ها (fallback برای تست‌های قدیمی بدون تزریق).
  const tradeReferencesOf = (): TradeReferenceRepository =>
    deps.tradeReferences ?? new InMemoryTradeReferenceRepository();

  // POST /network/trade-references — ثبت ارجاع تجاری (یکی از دو طرف).
  app.post('/network/trade-references', async (request, reply) => {
    const body = recordTradeReferenceSchema.parse(request.body);
    const created = await recordTradeReferenceUseCase(
      {
        tradeReferenceRepository: tradeReferencesOf(),
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        sellerOrganizationId: body.sellerOrganizationId,
        buyerOrganizationId: body.buyerOrganizationId,
        sourceDocumentType: body.sourceDocumentType,
        sourceDocumentId: body.sourceDocumentId,
        ...(body.counterDocumentRef !== undefined && body.counterDocumentRef !== null
          ? { counterDocumentRef: body.counterDocumentRef }
          : {}),
        correlationId: body.correlationId,
      },
    );
    return reply.status(201).send(serializeTradeReference(created));
  });

  // GET /network/trade-references — فهرست ارجاع‌های سازمان جاری.
  app.get('/network/trade-references', async (request, reply) => {
    const items = await listTradeReferencesUseCase(
      {
        tradeReferenceRepository: tradeReferencesOf(),
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      { organizationId: currentOrganizationId(request) },
    );
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const page = sliceList(items.map(serializeTradeReference), query);
    return reply.status(200).send({ items: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore });
  });

  // POST /network/trade-references/:id/transition — گذار وضعیت تطبیق.
  app.post('/network/trade-references/:id/transition', async (request, reply) => {
    const params = tradeReferenceParamsSchema.parse(request.params);
    const body = transitionTradeReferenceSchema.parse(request.body);
    const updated = await transitionTradeReferenceUseCase(
      {
        tradeReferenceRepository: tradeReferencesOf(),
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        id: params.id,
        organizationId: currentOrganizationId(request),
        status: body.status,
      },
    );
    return reply.status(200).send(serializeTradeReference(updated));
  });
}