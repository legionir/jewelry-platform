/** Pricing routes. */
import type { FastifyInstance } from 'fastify';
import { PricingError } from '../domain/errors.js';
import type { Clock, IdGenerator, PriceListRepository, RuleRepository, SnapshotRepository } from '../application/ports.js';
import { addPricingRuleUseCase, createPriceListUseCase, snapshotPriceUseCase } from '../application/pricing.js';
import { addRuleSchema, createListSchema, snapshotQuerySchema } from './pricing.schemas.js';

export interface PricingRoutesDeps {
  priceLists: PriceListRepository;
  rules: RuleRepository;
  snapshots: SnapshotRepository;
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
    const items = await deps.priceLists.list(orgOf(request));
    return { data: items, total: items.length };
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
    });
    return { data: snap };
  });
}
