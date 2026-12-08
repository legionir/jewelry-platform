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



describe('procurement — اسناد دوطرفه (دفتر مستقل هر طرف)', () => {
  /** ساخت سفارش خرید ثبت‌شده در دفتر خریدار؛ خروجی: id سفارش خرید. */
  async function createSubmittedPurchaseOrder(code: string): Promise<string> {
    const create = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code,
        supplierOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '3', unitPriceRial: '500' }],
      },
    });
    expect(create.statusCode).toBe(201);
    const poId = create.json().data.id;
    const submit = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/submit`,
      headers: HEADERS,
    });
    expect(submit.statusCode).toBe(200);
    return poId;
  }

  it('creates an independent mirror SalesOrder in the supplier ledger on PO creation', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/purchase-orders',
      headers: HEADERS,
      payload: {
        code: 'PO-B2B-1001',
        supplierOrganizationId: SUPPLIER,
        lines: [{ skuId: 'sku-gold-ring', quantity: '4', unitPriceRial: '250' }],
      },
    });
    expect(create.statusCode).toBe(201);
    const poId = create.json().data.id;

    const supplierList = await app.inject({
      method: 'GET',
      url: '/sales-orders',
      headers: SUPPLIER_HEADERS,
    });
    expect(supplierList.statusCode).toBe(200);
    expect(supplierList.json().total).toBeGreaterThanOrEqual(1);
    const mirror = supplierList
      .json()
      .data.find((o: { sourcePurchaseOrderId: string }) => o.sourcePurchaseOrderId === poId);
    expect(mirror).toBeDefined();
    expect(mirror.organizationId).toBe(SUPPLIER);
    expect(mirror.buyerOrganizationId).toBe(ORGANIZATION);
    expect(mirror.status).toBe('draft');
    expect(mirror.lines[0]).toMatchObject({ skuId: 'sku-gold-ring', quantity: '4', totalRial: '1000' });
    expect(mirror.totalRial).toBe('1000');
  });

  it('keeps statuses in sync when the buyer submits the purchase order', async () => {
    const poId = await createSubmittedPurchaseOrder('PO-B2B-1002');
    const supplierList = await app.inject({ method: 'GET', url: '/sales-orders', headers: SUPPLIER_HEADERS });
    const mirror = supplierList
      .json()
      .data.find((o: { sourcePurchaseOrderId: string }) => o.sourcePurchaseOrderId === poId);
    expect(mirror.status).toBe('submitted');
  });

  it('supplier can accept its own SalesOrder and the buyer PO follows', async () => {
    const poId = await createSubmittedPurchaseOrder('PO-B2B-1003');
    const supplierList = await app.inject({ method: 'GET', url: '/sales-orders', headers: SUPPLIER_HEADERS });
    const mirrorId = supplierList
      .json()
      .data.find((o: { sourcePurchaseOrderId: string }) => o.sourcePurchaseOrderId === poId).id;

    const accept = await app.inject({
      method: 'POST',
      url: `/sales-orders/${mirrorId}/status`,
      headers: SUPPLIER_HEADERS,
      payload: { to: 'accepted' },
    });
    expect(accept.statusCode).toBe(200);
    expect(accept.json().data.status).toBe('accepted');

    const buyerPo = await app.inject({
      method: 'GET',
      url: `/purchase-orders/${poId}`,
      headers: HEADERS,
    });
    expect(buyerPo.json().data.status).toBe('accepted');
  });

  it('hides the supplier SalesOrder from other organizations', async () => {
    await createSubmittedPurchaseOrder('PO-B2B-1004');
    const strangerList = await app.inject({
      method: 'GET',
      url: '/sales-orders',
      headers: { 'x-organization-id': 'org-stranger-test', 'x-actor-id': ACTOR },
    });
    expect(strangerList.statusCode).toBe(200);
    expect(strangerList.json().total).toBe(0);
  });

  it('supplier reject of SalesOrder requires a reason and syncs the buyer PO', async () => {
    const poId = await createSubmittedPurchaseOrder('PO-B2B-1005');
    const supplierList = await app.inject({ method: 'GET', url: '/sales-orders', headers: SUPPLIER_HEADERS });
    const mirror = supplierList
      .json()
      .data.find((o: { sourcePurchaseOrderId: string }) => o.sourcePurchaseOrderId === poId);

    const noReason = await app.inject({
      method: 'POST',
      url: `/sales-orders/${mirror.id}/status`,
      headers: SUPPLIER_HEADERS,
      payload: { to: 'rejected' },
    });
    expect(noReason.statusCode).toBe(422);
    expect(noReason.json().error.code).toBe('REASON_REQUIRED');

    const reject = await app.inject({
      method: 'POST',
      url: `/sales-orders/${mirror.id}/status`,
      headers: SUPPLIER_HEADERS,
      payload: { to: 'rejected', reason: 'عدم موجودی' },
    });
    expect(reject.statusCode).toBe(200);
    expect(reject.json().data.status).toBe('rejected');

    const buyerPo = await app.inject({ method: 'GET', url: `/purchase-orders/${poId}`, headers: HEADERS });
    expect(buyerPo.json().data.status).toBe('rejected');
    expect(buyerPo.json().data.rejectReason).toBe('عدم موجودی');
  });

  it('applies an approved ChangeRequest to both ledgers with version bump', async () => {
    const poId = await createSubmittedPurchaseOrder('PO-B2B-1006');

    const cr = await app.inject({
      method: 'POST',
      url: `/purchase-orders/${poId}/change-requests`,
      headers: HEADERS,
      payload: {
        reason: 'افزایش تعداد',
        lines: [{ skuId: 'sku-gold-ring', quantity: '9', unitPriceRial: '300' }],
      },
    });
    expect(cr.statusCode).toBe(201);
    const crId = cr.json().data.id;

    const decide = await app.inject({
      method: 'POST',
      url: `/change-requests/${crId}/decide`,
      headers: HEADERS,
      payload: { approve: true },
    });
    expect(decide.statusCode).toBe(200);
    expect(decide.json().data.purchaseOrder.version).toBe(2);

    const supplierList = await app.inject({ method: 'GET', url: '/sales-orders', headers: SUPPLIER_HEADERS });
    const mirror = supplierList
      .json()
      .data.find((o: { sourcePurchaseOrderId: string }) => o.sourcePurchaseOrderId === poId);
    expect(mirror.version).toBe(2);
    expect(mirror.lines[0].quantity).toBe('9');
    expect(mirror.totalRial).toBe('2700');
  });
});
