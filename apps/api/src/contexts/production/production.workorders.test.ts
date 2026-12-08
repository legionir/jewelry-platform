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

describe('production HTTP routes - workorders', () => {

  it('runs a full works-order → job-ticket → material issue/return/close workflow', async () => {
    // Setup: BOM + routing + released production order (reused pattern).
    const bom = await app.inject({
      method: 'POST',
      url: '/boms',
      headers: HEADERS,
      payload: {
        productId: 'ring-2',
        version: 1,
        components: [
          { componentId: 'gold-18k', quantity: '2', unit: 'g', scrapRate: '0' },
          { componentId: 'gems', quantity: '1', unit: 'piece', scrapRate: '0' },
        ],
        validFrom: '2026-01-01T00:00:00.000Z',
        createdBy: ACTOR,
      },
    });
    expect(bom.statusCode).toBe(201);
    const bomId = bom.json().data.id;

    const routing = await app.inject({
      method: 'POST',
      url: '/routings',
      headers: HEADERS,
      payload: {
        productId: 'ring-2',
        version: 1,
        operations: [
          {
            sequence: 1,
            operationType: 'casting',
            workCenterId: 'casting-cell',
            standardMinutes: '30',
            setupMinutes: '5',
          },
          {
            sequence: 2,
            operationType: 'setting',
            workCenterId: 'setting-cell',
            standardMinutes: '20',
            setupMinutes: '10',
          },
        ],
        validFrom: '2026-01-01T00:00:00.000Z',
        createdBy: ACTOR,
      },
    });
    expect(routing.statusCode).toBe(201);
    const routingId = routing.json().data.id;

    const order = await app.inject({
      method: 'POST',
      url: '/production-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-WO',
        productId: 'ring-2',
        quantity: '1',
        requestedDate: '2026-01-10T00:00:00.000Z',
      },
    });
    expect(order.statusCode).toBe(201);
    const orderId = order.json().data.id;

    const released = await app.inject({
      method: 'POST',
      url: `/production-orders/${orderId}/release`,
      headers: HEADERS,
      payload: {},
    });
    expect(released.statusCode).toBe(200);
    expect(released.json().data).toMatchObject({
      status: 'released',
      bomVersionId: bomId,
      routingVersionId: routingId,
    });

    const karigar = await app.inject({
      method: 'POST',
      url: '/karigars',
      headers: HEADERS,
      payload: {
        code: 'KRG-WO',
        name: 'پیمانکار',
        type: 'contractor',
        skills: ['casting', 'setting'],
      },
    });
    const karigarId = karigar.json().data.id;

    // Create work order against the released order.
    const workOrder = await app.inject({
      method: 'POST',
      url: `/production-orders/${orderId}/work-orders`,
      headers: HEADERS,
      payload: { code: 'WO-1' },
    });
    expect(workOrder.statusCode).toBe(201);
    const workOrderId = workOrder.json().data.id;
    expect(workOrder.json().data).toMatchObject({
      code: 'WO-1',
      status: 'draft',
      productionOrderId: orderId,
    });
    expect(workOrder.json().data.operations).toHaveLength(2);

    // Release work order.
    const woReleased = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/release`,
      headers: HEADERS,
      payload: {},
    });
    expect(woReleased.statusCode).toBe(200);
    expect(woReleased.json().data.status).toBe('released');

    // Assign operation 1 to karigar, then start & complete it.
    const assigned = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/operations/1/assign`,
      headers: HEADERS,
      payload: { karigarId },
    });
    expect(assigned.statusCode).toBe(201);
    expect(assigned.json().data.operations[0]).toMatchObject({
      sequence: 1,
      assignedKarigarId: karigarId,
    });

    const started = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/operations/1/status`,
      headers: HEADERS,
      payload: { to: 'in_progress' },
    });
    expect(started.statusCode).toBe(200);
    expect(started.json().data.operations[0].status).toBe('in_progress');

    const completed = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/operations/1/status`,
      headers: HEADERS,
      payload: { to: 'completed' },
    });
    expect(completed.statusCode).toBe(200);
    expect(completed.json().data.operations[0].status).toBe('completed');

    // Create a job ticket for this work order.
    const jobTicket = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/job-tickets`,
      headers: HEADERS,
      payload: { code: 'JT-1', karigarId },
    });
    expect(jobTicket.statusCode).toBe(201);
    const jobTicketId = jobTicket.json().data.id;
    expect(jobTicket.json().data).toMatchObject({
      code: 'JT-1',
      status: 'open',
      karigarId,
    });

    // Issue material to the karigar.
    const issue = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-issue`,
      headers: HEADERS,
      payload: { materialId: 'gold-18k', quantity: '2', description: 'تحویل طلا' },
    });
    expect(issue.statusCode).toBe(201);
    const lineId = issue.json().data.lines[0].lineId;
    expect(issue.json().data.lines[0]).toMatchObject({
      materialId: 'gold-18k',
      issuedQuantity: '2',
      returnedQuantity: '0',
    });

    // Return partial material.
    const ret = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-return`,
      headers: HEADERS,
      payload: { lineId, quantity: '0.5' },
    });
    expect(ret.statusCode).toBe(200);
    expect(ret.json().data.lines[0]).toMatchObject({
      returnedQuantity: '0.5',
    });

    // Closing with a still-outstanding line requires a reason (422).
    const closeWithoutReason = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/close`,
      headers: HEADERS,
      payload: {},
    });
    expect(closeWithoutReason.statusCode).toBe(422);

    // After returning the rest, close succeeds.
    const retAll = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-return`,
      headers: HEADERS,
      payload: { lineId, quantity: '1.5' },
    });
    expect(retAll.statusCode).toBe(200);

    const closed = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/close`,
      headers: HEADERS,
      payload: { reason: 'تکمیل کار' },
    });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().data.status).toBe('closed');

    // Tenant scoping: other tenant cannot see the job ticket.
    const otherTenant = await app.inject({
      method: 'GET',
      url: `/job-tickets/${jobTicketId}`,
      headers: { 'x-organization-id': 'org-other', 'x-actor-id': ACTOR },
    });
    expect(otherTenant.statusCode).toBe(404);
  });


  it('records consumption/scrap with exact decimals, rejects overdraw, tenant isolation and idempotency', async () => {
    // Setup chain (BOM → routing → order → release → work order → job ticket → issue).
    const bom = await app.inject({
      method: 'POST',
      url: '/boms',
      headers: HEADERS,
      payload: {
        productId: 'ring-3',
        version: 1,
        components: [
          { componentId: 'gold-18k', quantity: '2', unit: 'g', scrapRate: '0' },
        ],
        validFrom: '2026-01-01T00:00:00.000Z',
        createdBy: ACTOR,
      },
    });
    expect(bom.statusCode).toBe(201);
    const bomId = bom.json().data.id;

    const routing = await app.inject({
      method: 'POST',
      url: '/routings',
      headers: HEADERS,
      payload: {
        productId: 'ring-3',
        version: 1,
        operations: [
          {
            sequence: 1,
            operationType: 'casting',
            workCenterId: 'casting-cell',
            standardMinutes: '30',
            setupMinutes: '5',
          },
        ],
        validFrom: '2026-01-01T00:00:00.000Z',
        createdBy: ACTOR,
      },
    });
    expect(routing.statusCode).toBe(201);
    const routingId = routing.json().data.id;

    const order = await app.inject({
      method: 'POST',
      url: '/production-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-MT',
        productId: 'ring-3',
        quantity: '1',
        requestedDate: '2026-01-10T00:00:00.000Z',
      },
    });
    expect(order.statusCode).toBe(201);
    const orderId = order.json().data.id;

    const released = await app.inject({
      method: 'POST',
      url: `/production-orders/${orderId}/release`,
      headers: HEADERS,
      payload: {},
    });
    expect(released.statusCode).toBe(200);
    expect(released.json().data).toMatchObject({
      status: 'released',
      bomVersionId: bomId,
      routingVersionId: routingId,
    });

    const karigar = await app.inject({
      method: 'POST',
      url: '/karigars',
      headers: HEADERS,
      payload: {
        code: 'KRG-MT',
        name: 'استادکار مصرف',
        type: 'karigar',
        skills: ['casting'],
      },
    });
    const karigarId = karigar.json().data.id;

    const workOrder = await app.inject({
      method: 'POST',
      url: `/production-orders/${orderId}/work-orders`,
      headers: HEADERS,
      payload: { code: 'WO-MT' },
    });
    expect(workOrder.statusCode).toBe(201);
    const workOrderId = workOrder.json().data.id;

    const woReleased = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/release`,
      headers: HEADERS,
      payload: {},
    });
    expect(woReleased.statusCode).toBe(200);

    const assigned = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/operations/1/assign`,
      headers: HEADERS,
      payload: { karigarId },
    });
    expect(assigned.statusCode).toBe(201);

    const started = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/operations/1/status`,
      headers: HEADERS,
      payload: { to: 'in_progress' },
    });
    expect(started.statusCode).toBe(200);

    const completed = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/operations/1/status`,
      headers: HEADERS,
      payload: { to: 'completed' },
    });
    expect(completed.statusCode).toBe(200);

    const jobTicket = await app.inject({
      method: 'POST',
      url: `/work-orders/${workOrderId}/job-tickets`,
      headers: HEADERS,
      payload: { code: 'JT-MT', karigarId },
    });
    expect(jobTicket.statusCode).toBe(201);
    const jobTicketId = jobTicket.json().data.id;

    const issue = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-issue`,
      headers: HEADERS,
      payload: { materialId: 'gold-18k', quantity: '2', description: 'تحویل طلا' },
    });
    expect(issue.statusCode).toBe(201);
    const lineId = issue.json().data.lines[0].lineId;

    // Exact decimal quantities: consumption and scrap recorded verbatim as strings.
    const consume = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-transactions`,
      headers: HEADERS,
      payload: { lineId, type: 'consumption', quantity: '0.75', idempotencyKey: 'mt-consumption-1' },
    });
    expect(consume.statusCode).toBe(201);
    expect(consume.json().data).toMatchObject({
      lineId,
      materialId: 'gold-18k',
      type: 'consumption',
      quantity: '0.75',
    });

    const scrap = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-transactions`,
      headers: HEADERS,
      payload: { lineId, type: 'scrap', quantity: '0.25', idempotencyKey: 'mt-scrap-1' },
    });
    expect(scrap.statusCode).toBe(201);
    expect(scrap.json().data.quantity).toBe('0.25');

    // Retry idempotency: same payload returns the original event.
    const retry = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-transactions`,
      headers: HEADERS,
      payload: { lineId, type: 'consumption', quantity: '0.75', idempotencyKey: 'mt-consumption-1' },
    });
    expect(retry.statusCode).toBe(201);
    expect(retry.json().data.id).toBe(consume.json().data.id);

    // Key conflict: same key, different payload → 409.
    const conflict = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-transactions`,
      headers: HEADERS,
      payload: { lineId, type: 'consumption', quantity: '1', idempotencyKey: 'mt-consumption-1' },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error.code).toBe('IDEMPOTENCY_CONFLICT');

    // Overdraw rejection: spent 1.0, issued 2.0 → requesting 1.5 exceeds.
    const overdraw = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-transactions`,
      headers: HEADERS,
      payload: { lineId, type: 'consumption', quantity: '1.5', idempotencyKey: 'mt-overdraw-1' },
    });
    expect(overdraw.statusCode).toBe(409);
    expect(overdraw.json().error.code).toBe('MATERIAL_OVERDRAW');

    // Tenant isolation: another tenant cannot see the job ticket → 404.
    const otherTenant = await app.inject({
      method: 'POST',
      url: `/job-tickets/${jobTicketId}/material-transactions`,
      headers: { 'x-organization-id': 'org-other', 'x-actor-id': ACTOR },
      payload: { lineId, type: 'consumption', quantity: '0.1', idempotencyKey: 'mt-other-tenant' },
    });
    expect(otherTenant.statusCode).toBe(404);
  });
});
