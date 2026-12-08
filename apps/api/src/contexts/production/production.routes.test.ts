import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerProductionRoutes } from './presentation/production.routes.js';
import {
  FixedClock,
  InMemoryBomRepository,
  InMemoryFinishedGoodsReceiptRepository,
  InMemoryJobTicketRepository,
  InMemoryKarigarRepository,
  InMemoryMaterialTransactionRepository,
  InMemoryProductionAuditRepository,
  InMemoryProductionOrderRepository,
  InMemoryQcRepository,
  InMemoryRoutingRepository,
  InMemoryWorkOrderRepository,
  SequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';

const ORGANIZATION = 'org-production-test';
const ACTOR = 'user-production-test';
const HEADERS = {
  'x-organization-id': ORGANIZATION,
  'x-actor-id': ACTOR,
};

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  registerErrorHandler(app);
  registerProductionRoutes(app, {
    productionOrderRepository: new InMemoryProductionOrderRepository(),
    bomRepository: new InMemoryBomRepository(),
    routingRepository: new InMemoryRoutingRepository(),
    productionAuditRepository: new InMemoryProductionAuditRepository(),
    karigarRepository: new InMemoryKarigarRepository(),
    workOrderRepository: new InMemoryWorkOrderRepository(),
    jobTicketRepository: new InMemoryJobTicketRepository(),
    materialTransactionRepository: new InMemoryMaterialTransactionRepository(),
    qcRepository: new InMemoryQcRepository(),
    finishedGoodsReceiptRepository: new InMemoryFinishedGoodsReceiptRepository(),
    clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
    idGenerator: new SequentialIdGenerator('production-test'),
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('production HTTP routes', () => {

  it('requires an organization header, scopes orders by organization and validates payloads', async () => {
    const missingTenant = await app.inject({
      method: 'POST',
      url: '/production-orders',
      payload: {
        code: 'PO-1',
        productId: 'ring-1',
        quantity: '2',
        requestedDate: '2026-01-10T00:00:00.000Z',
      },
    });
    expect(missingTenant.statusCode).toBe(401);
    expect(missingTenant.json().error.code).toBe('ORGANIZATION_ID_REQUIRED');

    const created = await app.inject({
      method: 'POST',
      url: '/production-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-1',
        productId: 'ring-1',
        quantity: '2',
        requestedDate: '2026-01-10T00:00:00.000Z',
      },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data).toMatchObject({
      code: 'PO-1',
      organizationId: ORGANIZATION,
      status: 'draft',
    });

    const wrongOrganization = await app.inject({
      method: 'GET',
      url: '/production-orders',
      headers: { 'x-organization-id': 'other-org' },
    });
    expect(wrongOrganization.statusCode).toBe(200);
    expect(wrongOrganization.json()).toMatchObject({ data: [], total: 0 });

    const invalid = await app.inject({
      method: 'POST',
      url: '/production-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-2',
        productId: 'ring-1',
        quantity: '0',
        requestedDate: 'not-a-date',
      },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe('VALIDATION_ERROR');
  });


  it('pins BOM and routing revisions on release and serves a planning board', async () => {
    const bom = await app.inject({
      method: 'POST',
      url: '/boms',
      headers: HEADERS,
      payload: {
        productId: 'ring-1',
        version: 1,
        components: [{ componentId: 'gold-18k', quantity: '3', unit: 'g', scrapRate: '0.05' }],
        validFrom: '2026-01-01T00:00:00.000Z',
        createdBy: ACTOR,
      },
    });
    expect(bom.statusCode).toBe(201);

    const routing = await app.inject({
      method: 'POST',
      url: '/routings',
      headers: HEADERS,
      payload: {
        productId: 'ring-1',
        version: 1,
        operations: [{
          sequence: 1,
          operationType: 'casting',
          workCenterId: 'casting-cell',
          standardMinutes: '30',
          setupMinutes: '5',
        }],
        validFrom: '2026-01-01T00:00:00.000Z',
        createdBy: ACTOR,
      },
    });
    expect(routing.statusCode).toBe(201);

    const order = await app.inject({
      method: 'POST',
      url: '/production-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-RELEASE',
        productId: 'ring-1',
        quantity: '2',
        requestedDate: '2026-01-10T00:00:00.000Z',
      },
    });
    expect(order.statusCode).toBe(201);

    const released = await app.inject({
      method: 'POST',
      url: `/production-orders/${order.json().data.id}/release`,
      headers: HEADERS,
      payload: {},
    });
    expect(released.statusCode).toBe(200);
    expect(released.json().data).toMatchObject({
      status: 'released',
      bomVersionId: bom.json().data.id,
      routingVersionId: routing.json().data.id,
    });

    const listed = await app.inject({
      method: 'GET',
      url: '/production-orders?status=released',
      headers: HEADERS,
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().total).toBe(1);

    const board = await app.inject({
      method: 'GET',
      url: '/planning-board?workCenterCapacities%5Bcasting-cell%5D=60',
      headers: HEADERS,
    });
    expect(board.statusCode).toBe(200);
    expect(board.json().data.rows).toHaveLength(2);
    expect(board.json().data.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'PO-RELEASE', status: 'released' }),
      ]),
    );
    expect(board.json().data.workCenterLoads).toMatchObject([
      {
        workCenterId: 'casting-cell',
        loadMinutes: '60',
        setupMinutes: '5',
        orderCount: 1,
        dailyCapacityMinutes: null,
      },
    ]);
  });


  it('creates karigar profiles with rates and enforces tenant scoping', async () => {
    const karigar = await app.inject({
      method: 'POST',
      url: '/karigars',
      headers: HEADERS,
      payload: {
        code: 'KRG-1',
        name: 'استادکار علی',
        type: 'karigar',
        phone: '09120000001',
        skills: ['casting', 'polishing'],
      },
    });
    expect(karigar.statusCode).toBe(201);
    const karigarId = karigar.json().data.id;
    expect(karigar.json().data).toMatchObject({
      code: 'KRG-1',
      name: 'استادکار علی',
      type: 'karigar',
      active: true,
    });

    const rate = await app.inject({
      method: 'POST',
      url: `/karigars/${karigarId}/rates`,
      headers: HEADERS,
      payload: {
        operationType: 'casting',
        amount: '2500',
        unit: 'g',
        effectiveFrom: '2026-01-01T00:00:00.000Z',
      },
    });
    expect(rate.statusCode).toBe(201);
    expect(rate.json().data.rates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operationType: 'casting',
          amount: '2500',
          unit: 'g',
        }),
      ]),
    );

    const list = await app.inject({
      method: 'GET',
      url: '/karigars?type=karigar&skill=casting',
      headers: HEADERS,
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().data.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'KRG-1' })]),
    );

    const otherTenant = await app.inject({
      method: 'GET',
      url: `/karigars/${karigarId}`,
      headers: { 'x-organization-id': 'org-other', 'x-actor-id': ACTOR },
    });
    expect(otherTenant.statusCode).toBe(404);
  });

});
