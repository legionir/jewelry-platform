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

const ORG = 'org-production-e2e';
const ACTOR = 'actor-production-e2e';
const HEADERS = { 'x-organization-id': ORG, 'x-actor-id': ACTOR };
const OTHER_HEADERS = { 'x-organization-id': 'org-production-e2e-other', 'x-actor-id': ACTOR };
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
    clock: new FixedClock(new Date('2026-12-24T10:00:00.000Z')),
    idGenerator: new SequentialIdGenerator('e2e'),
  });
  await app.ready();
});

afterAll(async () => { await app.close(); });

describe('manufacturer flow end-to-end (BOM/routing → production → work → material → QC → receipt)', () => {
  it('proves every allowed production transition and rejects illegal jumps', async () => {
    const draft = await app.inject({
      method: 'POST', url: '/production-orders', headers: HEADERS,
      payload: { code: 'PO-E2E-FLOW', productId: 'ring-18k', quantity: '2', requestedDate: '2026-12-30T00:00:00.000Z' },
    });
    expect(draft.statusCode).toBe(201);
    const orderId = draft.json().data.id;

    const illegalClose = await app.inject({
      method: 'PATCH', url: `/production-orders/${orderId}/status`, headers: HEADERS, payload: { status: 'closed' },
    });
    expect(illegalClose.statusCode).toBe(409);

    const bomV1 = await app.inject({
      method: 'POST', url: '/boms', headers: HEADERS,
      payload: {
        productId: 'ring-18k', version: 1, createdBy: ACTOR, validFrom: '2026-12-20T00:00:00.000Z',
        components: [{ componentId: 'gold-18k', quantity: '4', unit: 'g', scrapRate: '0.02' }],
      },
    });
    expect(bomV1.statusCode).toBe(201);
    const bomV1Id = bomV1.json().data.id;
    const routingV1 = await app.inject({
      method: 'POST', url: '/routings', headers: HEADERS,
      payload: {
        productId: 'ring-18k', version: 1, createdBy: ACTOR, validFrom: '2026-12-20T00:00:00.000Z',
        operations: [
          { sequence: 1, operationType: 'casting', workCenterId: 'wc-cast', standardMinutes: '30', setupMinutes: '5' },
          { sequence: 2, operationType: 'polishing', workCenterId: 'wc-polish', standardMinutes: '20', setupMinutes: '5' },
        ],
      },
    });
    expect(routingV1.statusCode).toBe(201);
    const routingV1Id = routingV1.json().data.id;

    const released = await app.inject({
      method: 'POST', url: `/production-orders/${orderId}/release`, headers: HEADERS, payload: {},
    });
    expect(released.statusCode).toBe(200);
    expect(released.json().data).toMatchObject({
      status: 'released', bomVersionId: bomV1Id, routingVersionId: routingV1Id,
    });
    const releaseAgain = await app.inject({
      method: 'POST', url: `/production-orders/${orderId}/release`, headers: HEADERS, payload: {},
    });
    expect(releaseAgain.statusCode).toBe(409);

    const bomV2 = await app.inject({
      method: 'POST', url: `/boms/${bomV1Id}/next-version`, headers: HEADERS,
      payload: { validFrom: '2026-12-24T10:00:00.000Z', createdBy: ACTOR,
        components: [{ componentId: 'gold-21k', quantity: '4', unit: 'g', scrapRate: '0.02' }] },
    });
    expect(bomV2.statusCode).toBe(201);
    expect(bomV2.json().data).toMatchObject({ productId: 'ring-18k', version: 2 });
    const oldBom = await app.inject({ method: 'GET', url: `/production-orders/${orderId}`, headers: HEADERS });
    expect(oldBom.json().data.bomVersionId).toBe(bomV1Id);

    const karigar = await app.inject({
      method: 'POST', url: '/karigars', headers: HEADERS,
      payload: { code: 'KR-E2E', name: 'استادکار', type: 'karigar', skills: ['casting', 'polishing'] },
    });
    expect(karigar.statusCode).toBe(201);
    const karigarId = karigar.json().data.id;

    const workOrder = await app.inject({
      method: 'POST', url: `/production-orders/${orderId}/work-orders`, headers: HEADERS, payload: { code: 'WO-E2E' },
    });
    expect(workOrder.statusCode).toBe(201);
    const workOrderId = workOrder.json().data.id;
    expect(workOrder.json().data.operations).toHaveLength(2);

    const woReleased = await app.inject({ method: 'POST', url: `/work-orders/${workOrderId}/release`, headers: HEADERS, payload: {} });
    expect(woReleased.json().data.status).toBe('released');

    for (const seq of [1, 2]) {
      const assigned = await app.inject({
        method: 'POST', url: `/work-orders/${workOrderId}/operations/${seq}/assign`, headers: HEADERS, payload: { karigarId },
      });
      expect(assigned.statusCode).toBe(201);
    }
    const blockedStart = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/operations/2/status`, headers: HEADERS, payload: { to: 'in_progress' },
    });
    expect(blockedStart.statusCode).toBe(422);

    const ticket = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/job-tickets`, headers: HEADERS,
      payload: { code: 'JT-E2E', karigarId },
    });
    expect(ticket.statusCode).toBe(201);
    const ticketId = ticket.json().data.id;
    const issued = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/material-issue`, headers: HEADERS,
      payload: { materialId: 'gold-18k', description: 'طلای ۱۸ عیار', quantity: '4' },
    });
    expect(issued.statusCode).toBe(201);
    const lineId = issued.json().data.lines[0].lineId;

    const consumed = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/material-transactions`, headers: HEADERS,
      payload: { lineId, type: 'consumption', quantity: '3.2', idempotencyKey: 'e2e-consume-1' },
    });
    expect(consumed.statusCode).toBe(201);
    const retried = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/material-transactions`, headers: HEADERS,
      payload: { lineId, type: 'consumption', quantity: '3.2', idempotencyKey: 'e2e-consume-1' },
    });
    expect(retried.json().data.id).toBe(consumed.json().data.id);
    const scrap = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/material-transactions`, headers: HEADERS,
      payload: { lineId, type: 'scrap', quantity: '0.2', idempotencyKey: 'e2e-scrap-1' },
    });
    expect(scrap.statusCode).toBe(201);
    const returned = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/material-return`, headers: HEADERS,
      payload: { lineId, quantity: '0.6' },
    });
    expect(returned.statusCode).toBe(200);
    const closeWithoutReason = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/close`, headers: HEADERS, payload: {},
    });
    expect(closeWithoutReason.statusCode).toBe(422);
    const closed = await app.inject({
      method: 'POST', url: `/job-tickets/${ticketId}/close`, headers: HEADERS,
      payload: { reason: 'مصرف و ضایعات ثبت‌شده؛ اختلاف برگشت' },
    });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().data.status).toBe('closed');

    const op1Start = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/operations/1/status`, headers: HEADERS, payload: { to: 'in_progress' },
    });
    expect(op1Start.statusCode).toBe(200);
    const op1Done = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/operations/1/status`, headers: HEADERS, payload: { to: 'completed' },
    });
    expect(op1Done.json().data.operations[0].status).toBe('completed');
    await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/operations/2/status`, headers: HEADERS, payload: { to: 'in_progress' },
    });
    const woCompleted = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/operations/2/status`, headers: HEADERS, payload: { to: 'completed' },
    });
    expect(woCompleted.statusCode).toBe(200);
    expect(woCompleted.json().data.status).toBe('completed');

    const rejectedQc = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/qc`, headers: HEADERS,
      payload: { quantity: '2', disposition: 'rejected', inspectedBy: ACTOR, notes: 'عیار پایین' },
    });
    expect(rejectedQc.statusCode).toBe(201);
    const blockedReceipt = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/finished-goods-receipt`, headers: HEADERS,
      payload: { qcRecordId: rejectedQc.json().data.id },
    });
    expect(blockedReceipt.statusCode).toBe(409);
    expect(blockedReceipt.json().error.code).toBe('QC_NOT_ACCEPTED');

    const acceptedQc = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/qc`, headers: HEADERS,
      payload: { quantity: '2', disposition: 'accepted', inspectedBy: ACTOR },
    });
    expect(acceptedQc.statusCode).toBe(201);
    const receipt = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/finished-goods-receipt`, headers: HEADERS,
      payload: { qcRecordId: acceptedQc.json().data.id, idempotencyKey: 'e2e-receipt-1' },
    });
    expect(receipt.statusCode).toBe(201);
    expect(receipt.json().data).toMatchObject({ workOrderId, quantity: '2', idempotencyKey: 'e2e-receipt-1' });
    const repeatedReceipt = await app.inject({
      method: 'POST', url: `/work-orders/${workOrderId}/finished-goods-receipt`, headers: HEADERS,
      payload: { qcRecordId: acceptedQc.json().data.id, idempotencyKey: 'e2e-receipt-1' },
    });
    expect(repeatedReceipt.statusCode).toBe(201);
    expect(repeatedReceipt.json().data.id).toBe(receipt.json().data.id);

    const hiddenFromOther = await app.inject({
      method: 'GET', url: `/production-orders/${orderId}`, headers: OTHER_HEADERS,
    });
    expect(hiddenFromOther.statusCode).toBe(404);

    for (const to of ['in_progress', 'completed', 'closed'] as const) {
      const step = await app.inject({
        method: 'PATCH', url: `/production-orders/${orderId}/status`, headers: HEADERS, payload: { status: to },
      });
      expect(step.statusCode).toBe(200);
      expect(step.json().data.status).toBe(to);
    }
    const terminal = await app.inject({
      method: 'PATCH', url: `/production-orders/${orderId}/status`, headers: HEADERS, payload: { status: 'cancelled', reason: 'late' },
    });
    expect(terminal.statusCode).toBe(409);
  });

  it('requires an explicit reason to cancel a production order and keeps the tenant boundary', async () => {
    const order = await app.inject({
      method: 'POST', url: '/production-orders', headers: HEADERS,
      payload: { code: 'PO-E2E-CANCEL', productId: 'ring-18k', quantity: '1', requestedDate: '2026-12-30T00:00:00.000Z' },
    });
    const orderId = order.json().data.id;
    const noReason = await app.inject({
      method: 'PATCH', url: `/production-orders/${orderId}/status`, headers: HEADERS, payload: { status: 'cancelled' },
    });
    expect(noReason.statusCode).toBe(422);
    const cancelled = await app.inject({
      method: 'PATCH', url: `/production-orders/${orderId}/status`, headers: HEADERS,
      payload: { status: 'cancelled', reason: 'لغو مشتری' },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().data).toMatchObject({ status: 'cancelled', cancelReason: 'لغو مشتری' });
  });
});
