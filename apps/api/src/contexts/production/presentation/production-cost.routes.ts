import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Clock, IdGenerator, ProductionOrderRepository } from '../application/ports.js';
import { costProductionOrderUseCase, type ProductionCostRepository } from '../application/costing.js';
import { ProductionError } from '../domain/errors.js';

const decimal = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/);
const bodySchema = z.object({
  method: z.enum(['weighted_average', 'specific_identification']),
  lines: z.array(z.object({
    category: z.enum(['metal', 'labor', 'stone', 'overhead', 'external']),
    description: z.string().trim().min(1).max(200), quantity: decimal,
    unit: z.string().trim().min(1).max(20), unitRateRial: z.string().regex(/^[1-9]\d*$/),
    rateSource: z.string().trim().min(1).max(120), rateCapturedAt: z.string().datetime({ offset: true }),
    lotId: z.string().trim().min(1).max(120).nullable().optional(),
  })).min(1).max(200),
});

export interface ProductionCostRoutesDeps {
  productionOrderRepository: ProductionOrderRepository;
  productionCostRepository: ProductionCostRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

function orgId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (typeof id !== 'string' || !id.trim()) throw new ProductionError('ORGANIZATION_ID_REQUIRED', 'هدر x-organization-id الزامی است.', 401);
  return id.trim();
}
function actorId(request: { user?: { id: string } | null; headers: Record<string, unknown> }): string {
  if (request.user !== undefined) {
    if (request.user === null) throw new ProductionError('UNAUTHENTICATED', 'احراز هویت الزامی است.', 401);
    return request.user.id;
  }
  const raw = request.headers['x-actor-id'];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : 'system';
}

export function registerProductionCostRoutes(app: FastifyInstance, deps: ProductionCostRoutesDeps): void {
  app.post('/production-orders/:id/costing', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = bodySchema.parse(request.body);
    const result = await costProductionOrderUseCase(deps, {
      organizationId: orgId(request), productionOrderId: id,
      method: body.method,
      lines: body.lines.map((line) => ({
        ...line, rateCapturedAt: new Date(line.rateCapturedAt),
      })),
      actorId: actorId(request),
    });
    reply.code(201);
    return { data: result };
  });
  app.get('/production-orders/:id/costing', async (request) => {
    const { id } = request.params as { id: string };
    if (!await deps.productionOrderRepository.findById(orgId(request), id)) {
      throw new ProductionError('PRODUCTION_ORDER_NOT_FOUND', `دستور تولید یافت نشد: ${id}`, 404);
    }
    return { data: await deps.productionCostRepository.listByOrder(orgId(request), id) };
  });
}
