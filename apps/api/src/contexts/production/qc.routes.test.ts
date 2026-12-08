import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerProductionRoutes } from './presentation/production.routes.js';
import {
  FixedClock,
  InMemoryFinishedGoodsReceiptRepository,
  InMemoryJobTicketRepository,
  InMemoryProductionAuditRepository,
  InMemoryQcRepository,
  InMemoryWorkOrderRepository,
  SequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';
import type { FinishedGoodsReceipt, ProductionQcRecord } from './domain/qc.js';
import type { JobTicket } from './domain/job-ticket.js';
import type { WorkOrder } from './domain/work-order.js';

const ORGANIZATION = 'org-qc-test';
const OTHER_ORGANIZATION = 'org-qc-other';
const ACTOR = 'user-qc-test';
const HEADERS = {
  'x-organization-id': ORGANIZATION,
  'x-actor-id': ACTOR,
};
const OTHER_HEADERS = {
  'x-organization-id': OTHER_ORGANIZATION,
  'x-actor-id': ACTOR,
};

const CLOCK = new FixedClock(new Date('2026-01-01T00:00:00.000Z'));
const ID_GENERATOR = new SequentialIdGenerator('qc-test');

const workOrderRepository = new InMemoryWorkOrderRepository();
const jobTicketRepository = new InMemoryJobTicketRepository();
const qcRepository = new InMemoryQcRepository();
const finishedGoodsReceiptRepository = new InMemoryFinishedGoodsReceiptRepository();
const productionAuditRepository = new InMemoryProductionAuditRepository();

let app: FastifyInstance;

function completedWorkOrder(id: string, organizationId: string): WorkOrder {
  return {
    id,
    organizationId,
    code: `WO-${id}`,
    productionOrderId: 'po-qc',
    status: 'completed',
    operations: [
      {
        sequence: 1,
        operationType: 'casting',
        workCenterId: 'wc-1',
        standardMinutes: '10',
        setupMinutes: '5',
        status: 'completed',
        assignedKarigarId: 'karigar-1',
        startedAt: CLOCK.now(),
        completedAt: CLOCK.now(),
      },
    ],
    createdAt: CLOCK.now(),
    updatedAt: CLOCK.now(),
    cancelReason: null,
  };
}

function closedJobTicket(
  id: string,
  organizationId: string,
  workOrderId: string,
): JobTicket {
  return {
    id,
    organizationId,
    code: `JT-${id}`,
    workOrderId,
    productionOrderId: 'po-qc',
    karigarId: 'karigar-1',
    status: 'closed',
    lines: [],
    createdAt: CLOCK.now(),
    updatedAt: CLOCK.now(),
    closedAt: CLOCK.now(),
    closeReason: null,
    cancelReason: null,
  };
}

async function ledgerReceiptsForWorkOrder(workOrderId: string): Promise<FinishedGoodsReceipt[]> {
  return (await finishedGoodsReceiptRepository.listByOrganization(ORGANIZATION)).filter(
    (receipt) => receipt.workOrderId === workOrderId,
  );
}

async function seedWorkOrderWithClosedTickets(workOrderId: string, organizationId: string): Promise<void> {
  await workOrderRepository.create(completedWorkOrder(workOrderId, organizationId));
  await jobTicketRepository.create(closedJobTicket('jt-qc-1', organizationId, workOrderId));
}

async function recordQc(workOrderId: string, body: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: `/work-orders/${workOrderId}/qc`,
    headers: HEADERS,
    payload: body,
  });
}

async function postReceipt(workOrderId: string, body: Record<string, unknown>, headers = HEADERS) {
  return app.inject({
    method: 'POST',
    url: `/work-orders/${workOrderId}/finished-goods-receipt`,
    headers,
    payload: body,
  });
}

beforeAll(async () => {
  app = Fastify();
  registerErrorHandler(app);
  registerProductionRoutes(app, {
    productionOrderRepository: {} as never,
    bomRepository: {} as never,
    routingRepository: {} as never,
    productionAuditRepository,
    karigarRepository: {} as never,
    workOrderRepository,
    jobTicketRepository,
    materialTransactionRepository: {} as never,
    qcRepository,
    finishedGoodsReceiptRepository,
    clock: CLOCK,
    idGenerator: ID_GENERATOR,
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('production QC-gated finished-goods', () => {
  it('does not post a receipt before an accepted QC exists', async () => {
    const workOrderId = 'wo-pre-qc';
    await seedWorkOrderWithClosedTickets(workOrderId, ORGANIZATION);

    // No QC record exists at all → 404.
    const receipt = await postReceipt(workOrderId, { qcRecordId: 'qc-nonexistent' });
    expect(receipt.statusCode).toBe(404);
    expect(receipt.json().error.code).toBe('QC_RECORD_NOT_FOUND');
    expect(await finishedGoodsReceiptRepository.listByOrganization(ORGANIZATION)).toHaveLength(0);
  });

  it('does not post a receipt for a rejected QC', async () => {
    const workOrderId = 'wo-rejected';
    await seedWorkOrderWithClosedTickets(workOrderId, ORGANIZATION);

    const qc = await recordQc(workOrderId, {
      quantity: '1',
      disposition: 'rejected',
      inspectedBy: ACTOR,
    });
    expect(qc.statusCode).toBe(201);
    const qcRecord: ProductionQcRecord = qc.json().data;

    const receipt = await postReceipt(workOrderId, { qcRecordId: qcRecord.id });
    expect(receipt.statusCode).toBe(409);
    expect(receipt.json().error.code).toBe('QC_NOT_ACCEPTED');
    expect(await finishedGoodsReceiptRepository.listByOrganization(ORGANIZATION)).toHaveLength(0);
  });

  it('posts an accepted QC as a finished-goods receipt and is tenant isolated', async () => {
    const workOrderId = 'wo-accepted';
    await seedWorkOrderWithClosedTickets(workOrderId, ORGANIZATION);
    const otherWorkOrderId = 'wo-accepted-other';
    await seedWorkOrderWithClosedTickets(otherWorkOrderId, OTHER_ORGANIZATION);

    const qc = await recordQc(workOrderId, {
      quantity: '5',
      disposition: 'accepted',
      inspectedBy: ACTOR,
      notes: 'پذیرش نهایی',
    });
    expect(qc.statusCode).toBe(201);
    const qcRecord = qc.json().data;

    const receipt = await postReceipt(workOrderId, { qcRecordId: qcRecord.id });
    expect(receipt.statusCode).toBe(201);
    const posted: FinishedGoodsReceipt = receipt.json().data;
    expect(posted).toMatchObject({
      organizationId: ORGANIZATION,
      workOrderId,
      qcRecordId: qcRecord.id,
      quantity: '5',
      postedBy: ACTOR,
    });

    // The receipt exists in the tenant's ledger.
    const ledger = await finishedGoodsReceiptRepository.listByOrganization(ORGANIZATION);
    expect(ledger.map((r) => r.id)).toContain(posted.id);
    expect(await finishedGoodsReceiptRepository.listByOrganization(OTHER_ORGANIZATION)).toHaveLength(0);

    // Tenant isolation: another org cannot post against this org's QC record.
    const tenantIsolated = await postReceipt(otherWorkOrderId, { qcRecordId: qcRecord.id }, OTHER_HEADERS);
    expect(tenantIsolated.statusCode).toBe(404);

    // The other tenant CAN post its own accepted QC.
    const otherQc = await app.inject({
      method: 'POST',
      url: `/work-orders/${otherWorkOrderId}/qc`,
      headers: OTHER_HEADERS,
      payload: { quantity: '2', disposition: 'accepted', inspectedBy: ACTOR },
    });
    expect(otherQc.statusCode).toBe(201);
    const otherReceipt = await postReceipt(
      otherWorkOrderId,
      { qcRecordId: otherQc.json().data.id },
      OTHER_HEADERS,
    );
    expect(otherReceipt.statusCode).toBe(201);
    expect(await finishedGoodsReceiptRepository.listByOrganization(OTHER_ORGANIZATION)).toHaveLength(1);
  });

  it('does not duplicate a posting on retry with the same idempotency key', async () => {
    const workOrderId = 'wo-retry';
    await seedWorkOrderWithClosedTickets(workOrderId, ORGANIZATION);

    const qc = await recordQc(workOrderId, {
      quantity: '3',
      disposition: 'accepted',
      inspectedBy: ACTOR,
    });
    expect(qc.statusCode).toBe(201);
    const qcRecord = qc.json().data;

    const first = await postReceipt(workOrderId, {
      qcRecordId: qcRecord.id,
      idempotencyKey: 'receipt-retry-key',
    });
    expect(first.statusCode).toBe(201);

    // Same work order, same key → the original receipt is returned, no new row.
    const retry = await postReceipt(workOrderId, {
      qcRecordId: qcRecord.id,
      idempotencyKey: 'receipt-retry-key',
    });
    expect(retry.statusCode).toBe(201);
    expect(retry.json().data.id).toBe(first.json().data.id);
    expect(await ledgerReceiptsForWorkOrder(workOrderId)).toHaveLength(1);
  });
});
