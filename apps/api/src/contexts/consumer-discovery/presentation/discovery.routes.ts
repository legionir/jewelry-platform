/** Consumer-discovery routes: public search/inquiry/favorites/moderation. */
import type { FastifyInstance } from 'fastify';
import { DiscoveryError } from '../domain/errors.js';
import type { Clock, FavoriteRepository, IdGenerator, InquiryRepository, ModerationRepository, SellerProfileRepository } from '../application/ports.js';
import { addFavoriteUseCase, answerInquiryUseCase, closeInquiryUseCase, createInquiryUseCase, getSellerUseCase, listSellerInquiriesUseCase, removeFavoriteUseCase, reviewModerationUseCase, searchSellersUseCase, submitModerationUseCase, upsertSellerProfileUseCase } from '../application/discovery.js';
import { addFavoriteSchema, answerInquirySchema, createInquirySchema, overdueQuerySchema, removeFavoriteQuerySchema, reviewModerationSchema, searchSellersQuerySchema, submitModerationSchema, upsertProfileSchema } from './discovery.schemas.js';

export interface DiscoveryRoutesDeps {
  sellers: SellerProfileRepository;
  inquiries: InquiryRepository;
  favorites: FavoriteRepository;
  moderation: ModerationRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

function sellerOrgOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-organization-id'];
  if (typeof h !== 'string' || h.length === 0) {
    throw new DiscoveryError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return h;
}

/**
 * قالب کلید مصرف‌کننده: `guest-<base36>` (ساخته‌شده در مرورگر) یا شناسه
 * کاربر احرازشده. هر مقدار دیگری رد می‌شود تا کلید دلخواه پذیرفته نشود.
 */
const CONSUMER_KEY_PATTERN =
  /^((guest|user)-[a-z0-9]{1,64}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

function isValidConsumerKey(value: unknown): value is string {
  return typeof value === 'string' && CONSUMER_KEY_PATTERN.test(value);
}

function consumerOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-consumer-key'];
  if (!isValidConsumerKey(h)) {
    throw new DiscoveryError(
      'CONSUMER_KEY_REQUIRED',
      'هدر x-consumer-key الزامی است (قالب guest-<id> یا شناسه کاربر).',
      400,
    );
  }
  return h;
}

function optionalConsumer(request: { headers: Record<string, unknown> }): string | null {
  const h = request.headers['x-consumer-key'];
  return isValidConsumerKey(h) ? h : null;
}

export function registerDiscoveryRoutes(app: FastifyInstance, deps: DiscoveryRoutesDeps): void {
  const ctx = {
    sellers: deps.sellers, inquiries: deps.inquiries, favorites: deps.favorites,
    moderation: deps.moderation, clock: deps.clock, idGenerator: deps.idGenerator,
  };

  app.get('/discovery/sellers', async (request) => {
    const q = searchSellersQuerySchema.parse(request.query);
    const result = await searchSellersUseCase(ctx, {
      q: q.q, city: q.city, capability: q.capability,
      verified: q.verified === undefined ? undefined : q.verified === 'true',
      limit: q.limit, offset: q.offset,
    });
    return { data: result.items, total: result.total };
  });

  app.get('/discovery/sellers/:orgId', async (request) => {
    const { orgId } = request.params as { orgId: string };
    const profile = await getSellerUseCase(ctx, orgId);
    return { data: profile };
  });

  app.put('/discovery/seller/profile', async (request) => {
    const body = upsertProfileSchema.parse(request.body);
    const profile = await upsertSellerProfileUseCase(ctx, {
      organizationId: sellerOrgOf(request), displayName: body.displayName,
      city: body.city, bio: body.bio, capabilities: body.capabilities,
    });
    return { data: profile };
  });

  app.post('/discovery/inquiries', async (request, reply) => {
    const body = createInquirySchema.parse(request.body);
    const inquiry = await createInquiryUseCase(ctx, {
      sellerOrganizationId: body.sellerOrganizationId,
      consumerKey: optionalConsumer(request),
      listingRef: body.listingRef ?? null, message: body.message,
      contact: body.contact, consentGiven: body.consentGiven,
    });
    reply.code(201);
    return { data: inquiry };
  });

  app.get('/discovery/inquiries', async (request) => {
    const q = overdueQuerySchema.parse(request.query);
    const items = await listSellerInquiriesUseCase(ctx, {
      sellerOrganizationId: sellerOrgOf(request),
      overdueOnly: q.overdueOnly === 'true',
    });
    return { data: items, total: items.length };
  });

  app.post('/discovery/inquiries/:id/answer', async (request) => {
    const { id } = request.params as { id: string };
    const body = answerInquirySchema.parse(request.body);
    const result = await answerInquiryUseCase(ctx, {
      sellerOrganizationId: sellerOrgOf(request), inquiryId: id, message: body.message,
    });
    return { data: result.inquiry, withinSla: result.withinSla };
  });

  app.post('/discovery/inquiries/:id/close', async (request) => {
    const { id } = request.params as { id: string };
    sellerOrgOf(request);
    const inquiry = await closeInquiryUseCase(ctx, {
      sellerOrganizationId: sellerOrgOf(request), inquiryId: id,
    });
    return { data: inquiry };
  });

  app.get('/discovery/favorites', async (request) => {
    const items = await deps.favorites.listByConsumer(consumerOf(request));
    return { data: items, total: items.length };
  });

  app.post('/discovery/favorites', async (request, reply) => {
    const body = addFavoriteSchema.parse(request.body);
    const favorite = await addFavoriteUseCase(ctx, {
      consumerKey: consumerOf(request), kind: body.kind, refId: body.refId,
    });
    reply.code(201);
    return { data: favorite };
  });

  app.delete('/discovery/favorites', async (request) => {
    const q = removeFavoriteQuerySchema.parse(request.query);
    await removeFavoriteUseCase(ctx, {
      consumerKey: consumerOf(request), kind: q.kind, refId: q.refId,
    });
    return { data: { removed: true } };
  });

  app.post('/discovery/moderation', async (request, reply) => {
    const body = submitModerationSchema.parse(request.body);
    const report = await submitModerationUseCase(ctx, {
      targetType: body.targetType, targetOrgId: body.targetOrgId,
      targetId: body.targetId, reason: body.reason,
      reporterContact: body.reporterContact ?? null,
    });
    reply.code(201);
    return { data: report };
  });

  app.get('/discovery/moderation', async (request) => {
    const items = await deps.moderation.listByTargetOrg(sellerOrgOf(request));
    return { data: items, total: items.length };
  });

  app.post('/discovery/moderation/:id/review', async (request) => {
    const { id } = request.params as { id: string };
    const body = reviewModerationSchema.parse(request.body);
    const report = await reviewModerationUseCase(ctx, {
      targetOrgId: sellerOrgOf(request), reportId: id, action: body.action,
    });
    return { data: report };
  });
}
