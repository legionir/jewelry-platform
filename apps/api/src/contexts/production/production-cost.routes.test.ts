import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerProductionRoutes } from './presentation/production.routes.js';
import { registerProductionCostRoutes } from './presentation/production-cost.routes.js';
import {
  FixedClock, InMemoryBomRepository, InMemoryFinishedGoodsReceiptRepository, InMemoryJobTicketRepository,
  InMemoryKarigarRepository, InMemoryMaterialTransactionRepository, InMemoryProductionAuditRepository,
  InMemoryProductionCostRepository, InMemoryProductionOrderRepository, InMemoryQcRepository,
  InMemoryRoutingRepository, InMemoryWorkOrderRepository, SequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';

const org = 'org-cost';
const headers = { 'x-organization-id': org, 'x-actor-id': 'actor-cost' };
const orderRepo = new InMemoryProductionOrderRepository();
const costRepo = new InMemoryProductionCostRepository();
const clock = new FixedClock(new Date('2026-12-24T00:00:00Z'));
const ids = new SequentialIdGenerator('cost-route');
let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  registerErrorHandler(app);
  registerProductionRoutes(app, {
    productionOrderRepository: orderRepo, bomRepository: new InMemoryBomRepository(),
    routingRepository: new InMemoryRoutingRepository(), productionAuditRepository: new InMemoryProductionAuditRepository(),
    karigarRepository: new InMemoryKarigarRepository(), workOrderRepository: new InMemoryWorkOrderRepository(),
    jobTicketRepository: new InMemoryJobTicketRepository(), materialTransactionRepository: new InMemoryMaterialTransactionRepository(),
    qcRepository: new InMemoryQcRepository(), finishedGoodsReceiptRepository: new InMemoryFinishedGoodsReceiptRepository(),
    clock, idGenerator: ids,
  });
  registerProductionCostRoutes(app, { productionOrderRepository: orderRepo, productionCostRepository: costRepo, clock, idGenerator: ids });
  await app.ready();
});
afterAll(async () => app.close());

describe('production costing routes', () => {
  it('creates and lists a cost snapshot with captured category rates', async () => {
    const created = await app.inject({ method: 'POST', url: '/production-orders', headers, payload: {
      code: 'COST-1', productId: 'ring', quantity: '1', requestedDate: '2026-12-24T00:00:00.000Z',
    } });
    const orderId = created.json().data.id;
    const costing = await app.inject({ method: 'POST', url: `/production-orders/${orderId}/costing`, headers, payload: {
      method: 'weighted_average', lines: [
        { category: 'metal', description: '18k gold', quantity: '2', unit: 'g', unitRateRial: '5000000', rateSource: 'daily-gold-rate', rateCapturedAt: '2026-12-24T00:00:00.000Z' },
        { category: 'labor', description: 'setting', quantity: '1', unit: 'piece', unitRateRial: '300000', rateSource: 'labor-contract', rateCapturedAt: '2026-12-24T00:00:00.000Z' },
      ],
    } });
    expect(costing.statusCode).toBe(201);
    expect(costing.json().data.totalRial).toBe('10300000');
    const listed = await app.inject({ method: 'GET', url: `/production-orders/${orderId}/costing`, headers });
    expect(listed.json().data).toHaveLength(1);
    expect(listed.json().data[0].totalsRial.metal).toBe('10000000');
  });

  it('rejects costing for a missing order and invalid specific identification', async () => {
    const missing = await app.inject({ method: 'POST', url: '/production-orders/no-such/costing', headers, payload: {
      method: 'weighted_average', lines: [{ category: 'metal', description: 'gold', quantity: '1', unit: 'g', unitRateRial: '10', rateSource: 'spot', rateCapturedAt: '2026-12-24T00:00:00.000Z' }],
    } });
    expect(missing.statusCode).toBe(404);
    const created = await app.inject({ method: 'POST', url: '/production-orders', headers, payload: {
      code: 'COST-2', productId: 'ring', quantity: '1', requestedDate: '2026-12-24T00:00:00.000Z',
    } });
    const bad = await app.inject({ method: 'POST', url: `/production-orders/${created.json().data.id}/costing`, headers, payload: {
      method: 'specific_identification', lines: [{ category: 'metal', description: 'gold', quantity: '1', unit: 'g', unitRateRial: '10', rateSource: 'spot', rateCapturedAt: '2026-12-24T00:00:00.000Z' }],
    } });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().error.code).toBe('COSTING_LOT_REQUIRED');
  });
});
