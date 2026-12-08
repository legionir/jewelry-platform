import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerProcurementRoutes } from './presentation/procurement.routes.js';
import {
  InMemoryChangeRequestRepository,
  InMemoryPurchaseOrderRepository,
  InMemoryQuotationRepository,
  InMemoryRfqRepository,
  InMemorySalesOrderRepository,
} from './infrastructure/in-memory.repositories.js';

/** ساعت ثابت برای تست‌ها. */
class FixedClock {
  readonly #now: Date;
  constructor(now: Date) {
    this.#now = now;
  }
  now(): Date {
    return this.#now;
  }
}

/** تولید شناسه ترتیبی برای تست‌ها. */
class SequentialIdGenerator {
  #n = 0;
  generate(): string {
    this.#n += 1;
    return `id-${this.#n}`;
  }
}

const ORGANIZATION = 'org-procurement-test';
const SUPPLIER = 'org-supplier-test';
const ACTOR = 'user-procurement-test';
const HEADERS = {
  'x-organization-id': ORGANIZATION,
  'x-actor-id': ACTOR,
};
const SUPPLIER_HEADERS = {
  'x-organization-id': SUPPLIER,
  'x-actor-id': ACTOR,
};

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  registerErrorHandler(app);
  registerProcurementRoutes(app, {
    rfqRepository: new InMemoryRfqRepository(),
    quotationRepository: new InMemoryQuotationRepository(),
    purchaseOrderRepository: new InMemoryPurchaseOrderRepository(),
    changeRequestRepository: new InMemoryChangeRequestRepository(),
    salesOrderRepository: new InMemorySalesOrderRepository(),
    clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
    idGenerator: new SequentialIdGenerator(),
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

/** ساخت یک RFQ ثبت‌شده و بازگرداندن id آن. */
async function createSubmittedRfq(): Promise<string> {
  const create = await app.inject({
    method: 'POST',
    url: '/rfqs',
    headers: HEADERS,
    payload: {
      code: `RFQ-T${Date.now()}-${Math.floor(Math.random() * 1000000)}`,
      sourceOrganizationId: SUPPLIER,
      requestedDeliveryDate: '2026-02-01T00:00:00.000Z',
      lines: [{ skuId: 'sku-gold-ring', quantity: '10' }],
    },
  });
  expect(create.statusCode).toBe(201);
  const id = create.json().data.id;
  const submit = await app.inject({
    method: 'POST',
    url: `/rfqs/${id}/submit`,
    headers: HEADERS,
  });
  expect(submit.statusCode).toBe(200);
  expect(submit.json().data.status).toBe('submitted');
  return id;
}

describe('procurement — RFQ', () => {
  it('creates an RFQ in draft state with validated lines', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/rfqs',
      headers: HEADERS,
      payload: {
        code: 'RFQ-2001',
        sourceOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '5' }],
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data).toMatchObject({
      status: 'draft',
      sourceOrganizationId: SUPPLIER,
      organizationId: ORGANIZATION,
    });
    expect(res.json().data.lines).toHaveLength(1);
  });

  it('rejects an RFQ with no lines', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/rfqs',
      headers: HEADERS,
      payload: { code: 'RFQ-2002', sourceOrganizationId: SUPPLIER, lines: [] },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a duplicate RFQ code in the same organization', async () => {
    const payload = {
      code: 'RFQ-2003',
      sourceOrganizationId: SUPPLIER,
      lines: [{ skuId: 'sku-gold-ring', quantity: '1' }],
    };
    const first = await app.inject({ method: 'POST', url: '/rfqs', headers: HEADERS, payload });
    expect(first.statusCode).toBe(201);
    const second = await app.inject({ method: 'POST', url: '/rfqs', headers: HEADERS, payload });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('DUPLICATE_DOCUMENT_CODE');
  });

  it('cancels an RFQ with a reason', async () => {
    const id = await createSubmittedRfq();
    const res = await app.inject({
      method: 'POST',
      url: `/rfqs/${id}/cancel`,
      headers: HEADERS,
      payload: { reason: 'تغییر برنامه تأمین' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('cancelled');
    expect(res.json().data.cancelReason).toBe('تغییر برنامه تأمین');
  });

  it('cancellation without reason is rejected', async () => {
    const id = await createSubmittedRfq();
    const res = await app.inject({
      method: 'POST',
      url: `/rfqs/${id}/cancel`,
      headers: HEADERS,
      payload: { reason: '' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('enforces tenant scoping for RFQ access', async () => {
    const id = await createSubmittedRfq();
    const other = await app.inject({
      method: 'GET',
      url: `/rfqs/${id}`,
      headers: { 'x-organization-id': 'org-other', 'x-actor-id': ACTOR },
    });
    expect(other.statusCode).toBe(404);
  });
});

describe('procurement — quotation', () => {
  it('issues a quotation against a submitted RFQ with price snapshot', async () => {
    const rfqId = await createSubmittedRfq();
    const res = await app.inject({
      method: 'POST',
      url: `/rfqs/${rfqId}/quotations`,
      headers: SUPPLIER_HEADERS,
      payload: {
        code: 'QT-1001',
        validUntil: '2026-01-15T00:00:00.000Z',
        terms: 'حمل بر عهده خریدار',
        lines: [{ skuId: 'sku-gold-ring', quantity: '10', unitPriceRial: '2500000' }],
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data).toMatchObject({
      status: 'issued',
      buyerOrganizationId: ORGANIZATION,
      rfqId,
    });
    expect(res.json().data.lines[0]).toMatchObject({
      quantity: '10',
      unitPriceRial: '2500000',
      totalRial: '25000000',
    });
  });

  it('rejects issuing a quotation for an RFQ that is not submitted', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/rfqs',
      headers: HEADERS,
      payload: {
        code: 'RFQ-3001',
        sourceOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '2' }],
      },
    });
    const rfqId = create.json().data.id;
    const res = await app.inject({
      method: 'POST',
      url: `/rfqs/${rfqId}/quotations`,
      headers: SUPPLIER_HEADERS,
      payload: {
        code: 'QT-3001',
        lines: [{ skuId: 'sku-gold-ring', quantity: '2', unitPriceRial: '1000' }],
      },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('INVALID_DOCUMENT_STATE');
  });

  it('accepts an issued quotation (buyer side)', async () => {
    const rfqId = await createSubmittedRfq();
    const issue = await app.inject({
      method: 'POST',
      url: `/rfqs/${rfqId}/quotations`,
      headers: SUPPLIER_HEADERS,
      payload: {
        code: 'QT-3002',
        validUntil: '2026-01-20T00:00:00.000Z',
        lines: [{ skuId: 'sku-gold-ring', quantity: '4', unitPriceRial: '100000' }],
      },
    });
    expect(issue.statusCode).toBe(201);
    const quotationId = issue.json().data.id;

    const accept = await app.inject({
      method: 'POST',
      url: `/quotations/${quotationId}/accept`,
      headers: HEADERS,
    });
    expect(accept.statusCode).toBe(200);
    expect(accept.json().data.status).toBe('accepted');
  });

  it('rejects an issued quotation', async () => {
    const rfqId = await createSubmittedRfq();
    const issue = await app.inject({
      method: 'POST',
      url: `/rfqs/${rfqId}/quotations`,
      headers: SUPPLIER_HEADERS,
      payload: {
        code: 'QT-3003',
        validUntil: '2026-01-20T00:00:00.000Z',
        lines: [{ skuId: 'sku-gold-ring', quantity: '2', unitPriceRial: '100000' }],
      },
    });
    const quotationId = issue.json().data.id;
    const reject = await app.inject({
      method: 'POST',
      url: `/quotations/${quotationId}/reject`,
      headers: HEADERS,
    });
    expect(reject.statusCode).toBe(200);
    expect(reject.json().data.status).toBe('rejected');
  });
});

describe('procurement — purchase order', () => {
  it('creates a purchase order manually with price snapshot', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-1001',
        supplierOrganizationId: SUPPLIER,
        expectedDeliveryDate: '2026-02-10T00:00:00.000Z',
        lines: [{ skuId: 'sku-gold-ring', quantity: '6', unitPriceRial: '1200000' }],
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data).toMatchObject({
      status: 'draft',
      supplierOrganizationId: SUPPLIER,
      version: 1,
    });
    expect(res.json().data.lines[0].totalRial).toBe('7200000');
  });

  it('creates a purchase order from an accepted quotation with price snapshot', async () => {
    const rfqId = await createSubmittedRfq();
    const issue = await app.inject({
      method: 'POST',
      url: `/rfqs/${rfqId}/quotations`,
      headers: SUPPLIER_HEADERS,
      payload: {
        code: 'QT-4001',
        validUntil: '2026-01-25T00:00:00.000Z',
        lines: [{ skuId: 'sku-gold-ring', quantity: '8', unitPriceRial: '750000' }],
      },
    });
    const quotationId = issue.json().data.id;
    const accept = await app.inject({
      method: 'POST',
      url: `/quotations/${quotationId}/accept`,
      headers: HEADERS,
    });
    expect(accept.statusCode).toBe(200);

    const res = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-4001',
        supplierOrganizationId: SUPPLIER,
        sourceQuotationId: quotationId,
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data).toMatchObject({
      status: 'draft',
      sourceQuotationId: quotationId,
      sourceRfqId: rfqId,
    });
    expect(res.json().data.lines[0]).toMatchObject({
      quantity: '8',
      unitPriceRial: '750000',
      totalRial: '6000000',
    });
  });

  it('rejects creating a PO from a quotation that is not accepted', async () => {
    const rfqId = await createSubmittedRfq();
    const issue = await app.inject({
      method: 'POST',
      url: `/rfqs/${rfqId}/quotations`,
      headers: SUPPLIER_HEADERS,
      payload: {
        code: 'QT-4002',
        validUntil: '2026-01-25T00:00:00.000Z',
        lines: [{ skuId: 'sku-gold-ring', quantity: '2', unitPriceRial: '50000' }],
      },
    });
    const quotationId = issue.json().data.id;
    const res = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-4002',
        supplierOrganizationId: SUPPLIER,
        sourceQuotationId: quotationId,
      },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('INVALID_DOCUMENT_STATE');
  });

  it('submits and transitions a purchase order to accepted/rejected/cancelled', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-1002',
        supplierOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '3', unitPriceRial: '500000' }],
      },
    });
    const poId = create.json().data.id;

    const submit = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/submit`,
      headers: HEADERS,
    });
    expect(submit.statusCode).toBe(200);
    expect(submit.json().data.status).toBe('submitted');

    const reject = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/status`,
      headers: HEADERS,
      payload: { to: 'rejected', reason: 'عدم توافق قیمت' },
    });
    expect(reject.statusCode).toBe(200);
    expect(reject.json().data.status).toBe('rejected');
    expect(reject.json().data.rejectReason).toBe('عدم توافق قیمت');
  });

  it('rejects cancellation without reason', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-1003',
        supplierOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '1', unitPriceRial: '100' }],
      },
    });
    const poId = create.json().data.id;
    const cancel = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/status`,
      headers: HEADERS,
      payload: { to: 'cancelled', reason: '' },
    });
    expect(cancel.statusCode).toBe(422);
  });
});

describe('procurement — change request', () => {
  it('creates, approves, and applies a change request to a submitted PO', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-2001',
        supplierOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '2', unitPriceRial: '1000' }],
      },
    });
    const poId = create.json().data.id;
    await app.inject({ method: 'POST', url: `/purchase-orders/${poId}/submit`, headers: HEADERS });

    const cr = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/change-requests`,
      headers: HEADERS,
      payload: {
        reason: 'افزایش تعداد',
        lines: [{ skuId: 'sku-gold-ring', quantity: '5', unitPriceRial: '900' }],
      },
    });
    expect(cr.statusCode).toBe(201);
    const crId = cr.json().data.id;
    expect(cr.json().data.status).toBe('pending');

    const decide = await app.inject({
      method: 'POST',
      url: `/change-requests/${crId}/decide`,
      headers: HEADERS,
      payload: { approve: true, note: 'تأییدشد' },
    });
    expect(decide.statusCode).toBe(200);
    expect(decide.json().data.changeRequest.status).toBe('approved');
    expect(decide.json().data.purchaseOrder.version).toBe(2);
    expect(decide.json().data.purchaseOrder.lines[0].quantity).toBe('5');
    expect(decide.json().data.purchaseOrder.lines[0].unitPriceRial).toBe('900');
  });

  it('creates a change request only when PO is not draft', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-2002',
        supplierOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '1', unitPriceRial: '100' }],
      },
    });
    const poId = create.json().data.id;
    const cr = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/change-requests`,
      headers: HEADERS,
      payload: { reason: 'x', lines: [{ skuId: 'sku-gold-ring', quantity: '2', unitPriceRial: '100' }] },
    });
    expect(cr.statusCode).toBe(409);
  });
});