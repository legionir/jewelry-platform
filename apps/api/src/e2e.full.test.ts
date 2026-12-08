/** Full regression E2E — B2B two-sided order + partial receipt/return + price immutability. */
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerProcurementRoutes } from './contexts/procurement/presentation/procurement.routes.js';
import {
  InMemoryChangeRequestRepository,
  InMemoryPurchaseOrderRepository,
  InMemoryQuotationRepository,
  InMemoryRfqRepository,
  InMemorySalesOrderRepository,
} from './contexts/procurement/infrastructure/in-memory.repositories.js';

class FixedClock { now() { return new Date('2026-01-01T00:00:00.000Z'); } }
class Seq { n = 0; generate() { this.n += 1; return 'e2e-' + this.n; } }

const BUYER = 'org-e2e-buyer';
const SUPPLIER = 'org-e2e-supplier';
const ACTOR = 'user-e2e';
const BH = { 'x-organization-id': BUYER, 'x-actor-id': ACTOR };
const SH = { 'x-organization-id': SUPPLIER, 'x-actor-id': ACTOR };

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
    clock: new FixedClock(),
    idGenerator: new Seq(),
  });
  await app.ready();
});
afterAll(async () => { await app.close(); });

describe('e2e — B2B full flow', () => {
  it('RFQ -> quotation -> PO -> mirror sales -> receipt -> return, price immutable', async () => {
    const uniq = Date.now().toString(36) + Math.floor(Math.random() * 1000000).toString();
    const rfq = await app.inject({ method: 'POST', url: '/rfqs', headers: BH, payload: { code: 'E2E-RFQ-' + uniq, sourceOrganizationId: SUPPLIER, lines: [{ skuId: 'sku-gold-ring', quantity: '10' }] } });
    expect(rfq.statusCode).toBe(201);
    const rfqId = rfq.json().data.id;
    expect((await app.inject({ method: 'POST', url: '/rfqs/' + rfqId + '/submit', headers: BH })).statusCode).toBe(200);
    const qt = await app.inject({ method: 'POST', url: '/rfqs/' + rfqId + '/quotations', headers: SH, payload: { code: 'E2E-QT-' + uniq, validUntil: '2026-02-01T00:00:00.000Z', lines: [{ skuId: 'sku-gold-ring', quantity: '10', unitPriceRial: '1000000' }] } });
    if (qt.statusCode !== 201) console.log('QT FAIL', qt.statusCode, qt.body);
    expect(qt.statusCode).toBe(201);
    const qId = qt.json().data.id;
    expect((await app.inject({ method: 'POST', url: '/quotations/' + qId + '/accept', headers: BH })).statusCode).toBe(200);
    const po = await app.inject({ method: 'POST', url: '/purchase-orders', headers: BH, payload: { code: 'E2E-PO-' + uniq, supplierOrganizationId: SUPPLIER, sourceQuotationId: qId } });
    expect(po.statusCode).toBe(201);
    const poId = po.json().data.id;
    expect(po.json().data.lines[0].totalRial).toBe('10000000');
    expect((await app.inject({ method: 'POST', url: '/purchase-orders/' + poId + '/submit', headers: BH })).statusCode).toBe(200);
    const supList = await app.inject({ method: 'GET', url: '/sales-orders', headers: SH });
    expect(supList.statusCode).toBe(200);
    const mirror = supList.json().data.find((o: any) => o.sourcePurchaseOrderId === poId);
    expect(mirror).toBeDefined();
    expect(mirror.totalRial).toBe('10000000');
    const lineId = po.json().data.lines[0].lineId;
    const rc = await app.inject({ method: 'POST', url: '/purchase-orders/' + poId + '/receipts', headers: BH, payload: { lineId, quantity: '4', unitPriceRial: '1000000' } });
    expect(rc.statusCode).toBe(201);
    expect(rc.json().data.receivedQuantity).toBe('4');
    const receiptId = rc.json().data.receipts[0].receiptId;
    const rt = await app.inject({ method: 'POST', url: '/purchase-orders/' + poId + '/returns', headers: BH, payload: { receiptId, lineId, quantity: '1', unitPriceRial: '1000000' } });
    expect(rt.statusCode).toBe(201);
    expect(rt.json().data.returnedQuantity).toBe('1');
    const finalPo = await app.inject({ method: 'GET', url: '/purchase-orders/' + poId, headers: BH });
    expect(finalPo.json().data.totalRial).toBe('10000000');
  });
});
