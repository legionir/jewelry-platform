/** Pricing routes. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { PricingError } from '../domain/errors.js';
import type { Clock, IdGenerator, PriceListRepository, RuleRepository, SnapshotRepository } from '../application/ports.js';
import { addPricingRuleUseCase, createPriceListUseCase, snapshotPriceUseCase } from '../application/pricing.js';
import { addRuleSchema, createListSchema, decimalSchema, snapshotQuerySchema } from './pricing.schemas.js';
import { recordRateObservationUseCase, approveRateObservationUseCase, rejectRateObservationUseCase, latestValidObservationUseCase } from '../application/observations.js';
import type { RateObservationRepository } from '../application/observations.js';
import { InMemoryRateObservationRepository } from '../infrastructure/observation.repository.js';

export interface PricingRoutesDeps {
  priceLists: PriceListRepository;
  rules: RuleRepository;
  snapshots: SnapshotRepository;
  observations?: RateObservationRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

function orgOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-organization-id'];
  if (typeof h !== 'string' || h.length === 0) {
    throw new PricingError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return h;
}

/** schema ثبت مشاهده نرخ. */
const recordObservationSchema = z.object({
  organizationId: z.string().min(1).nullable().optional(),
  metalCode: z.string().min(1).max(16),
  finenessBasis: z.number().int().min(1).max(1000),
  pricePerGramRial: decimalSchema,
  sourceCode: z.string().min(1).max(64),
  validUntil: z.string().datetime().nullable().optional(),
});

/** schema جدیدترین مشاهده معتبر. */
const latestObservationQuerySchema = z.object({
  organizationId: z.string().min(1).nullable().optional(),
  metalCode: z.string().min(1).max(16),
  at: z.string().datetime().optional(),
});

/** تأییدکننده: اولویت با کاربر احرازشده از توکن، سپس هدر (تست). */
function approvedByOf(request: {
  user?: { id: string } | null;
  headers: Record<string, unknown>;
}): string {
  const h =
    request.user !== undefined
      ? (request.user?.id ?? '')
      : request.headers['x-user-id'];
  if (typeof h !== 'string' || h.length === 0) throw new PricingError('APPROVER_REQUIRED', 'شناسه تأییدکننده الزامی است.', 401);
  return h;
}
export function registerPricingRoutes(app: FastifyInstance, deps: PricingRoutesDeps): void {
  app.post('/pricing/lists', async (request, reply) => {
    const body = createListSchema.parse(request.body);
    const list = await createPriceListUseCase(deps, {
      organizationId: orgOf(request), code: body.code, name: body.name,
      customerOrganizationId: body.customerOrganizationId ?? null,
    });
    reply.code(201);
    return { data: list };
  });

  app.get('/pricing/lists', async (request) => {
    const q = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const items = await deps.priceLists.list(orgOf(request));
    const page = sliceList(items, q);
    return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
  });

  app.post('/pricing/lists/:id/rules', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = addRuleSchema.parse(request.body);
    const rule = await addPricingRuleUseCase(deps, {
      organizationId: orgOf(request), priceListId: id, skuId: body.skuId,
      unitPriceRial: body.unitPriceRial,
      effectiveFrom: new Date(body.effectiveFrom),
      effectiveTo: body.effectiveTo == null ? null : new Date(body.effectiveTo),
    });
    reply.code(201);
    return { data: rule };
  });

  app.get('/pricing/snapshot', async (request) => {
    const q = snapshotQuerySchema.parse(request.query);
    const snap = await snapshotPriceUseCase(deps, {
      organizationId: orgOf(request), priceListId: q.priceListId, skuId: q.skuId,
      at: q.at === undefined ? deps.clock.now() : new Date(q.at),
      rateObservationId: q.rateObservationId,
    });
    return { data: snap };
  });

  // fallback مخزن مشاهدات.
  const observationsOf = (): RateObservationRepository =>
    deps.observations ?? new InMemoryRateObservationRepository();

  // POST /pricing/observations — ثبت مشاهده نرخ.
  app.post('/pricing/observations', async (request, reply) => {
    const body = recordObservationSchema.parse(request.body);
    const observation = await recordRateObservationUseCase(
      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },
      {
        organizationId: body.organizationId ?? orgOf(request),
        metalCode: body.metalCode,
        finenessBasis: body.finenessBasis,
        pricePerGramRial: body.pricePerGramRial,
        sourceCode: body.sourceCode,
        validUntil: body.validUntil === undefined || body.validUntil === null ? null : new Date(body.validUntil),
      },
    );
    reply.code(201);
    return { data: observation };
  });

  // GET /pricing/observations/latest — جدیدترین مشاهده معتبر.
  app.get('/pricing/observations/latest', async (request) => {
    const q = latestObservationQuerySchema.parse(request.query);
    const observation = await latestValidObservationUseCase(
      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },
      {
        organizationId: q.organizationId ?? orgOf(request),
        metalCode: q.metalCode,
        at: q.at === undefined ? deps.clock.now() : new Date(q.at),
      },
    );
    return { data: observation };
  });

  // POST /pricing/observations/:id/approve — تأیید مشاهده نرخ.
  app.post('/pricing/observations/:id/approve', async (request) => {
    const { id } = request.params as { id: string };
    const observation = await approveRateObservationUseCase(
      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },
      { id, approvedBy: approvedByOf(request) },
    );
    return { data: observation };
  });

  // POST /pricing/observations/:id/reject — رد مشاهده نرخ.
  app.post('/pricing/observations/:id/reject', async (request) => {
    const { id } = request.params as { id: string };
    const observation = await rejectRateObservationUseCase(
      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },
      { id },
    );
    return { data: observation };
  });
}
