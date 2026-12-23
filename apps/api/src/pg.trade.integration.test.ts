/**
 * تست یکپارچه واقعی روی PostgreSQL (اختیاری).
 *
 * فقط وقتی اجرا می‌شود که `DATABASE_URL` به یک Postgres قابل‌دسترس اشاره کند:
 *   DATABASE_URL=postgres://postgres:postgres@localhost:5432/jip pnpm --filter @jip/api test
 *
 * migrationها idempotent اجرا می‌شوند و سپس مسیرهای واقعی HTTP روی
 * repositoryهای Kysely (نه in-memory) آزموده می‌شوند.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, destroyDb, migrations, runMigrations, type JipDb } from '@jip/database';
import { buildApp } from './app.js';
import type { Env } from './env.js';

const databaseUrl = process.env.DATABASE_URL;
const describePg = databaseUrl !== undefined && /^postgres(ql)?:\/\//.test(databaseUrl) ? describe : describe.skip;

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  LOG_LEVEL: 'info',
  DATABASE_URL: databaseUrl ?? 'postgres://user:pass@localhost:5432/jip',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY: 'minioadmin',
  S3_SECRET_KEY: 'minioadmin',
  S3_BUCKET: 'jip-dev',
  S3_FORCE_PATH_STYLE: true,
  JWT_SECRET: 'test-secret-that-is-at-least-32-chars-long!!',
  OTP_SECRET: 'test-otp-secret-that-is-at-least-32-chars!!',
  CORS_ORIGINS: ['http://localhost:4200'],
};

describePg('PostgreSQL integration (real DB, Kysely repositories)', () => {
  let db: JipDb;
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = Math.random().toString(36).slice(2, 8);

  beforeAll(async () => {
    db = createDb({ databaseUrl: databaseUrl as string });
    await runMigrations(db, migrations);
    app = await buildApp({ env: testEnv, db });
    await app.ready();
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await destroyDb(db);
  });

  let phoneSeq = 0;
  function nextPhone(): string {
    phoneSeq += 1;
    const tail = String(Date.now() % 10_000_000).padStart(7, '0');
    // ۱۱ رقم ثابت: ۰۹۱۹ + ۴ رقم زمان + ۳ رقم شمارنده (فقط ۰–۹ بودن شمارنده کافی نبود).
    return '0919' + tail.slice(0, 4) + String(phoneSeq % 1000).padStart(3, '0');
  }

  async function login(): Promise<{ token: string; orgId: string }> {
    const phone = nextPhone();
    // هر ورود IP مجزا دارد تا محدودیت ۵ درخواست/دقیقه OTP روی یک IP فعال نشود.
    const remoteAddress = `10.20.${Math.floor(phoneSeq / 200)}.${(phoneSeq % 200) + 1}`;
    const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone }, remoteAddress });
    expect(req.statusCode, JSON.stringify(req.json())).toBe(200);
    const verify = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone, code: req.json().devCode as string },
      remoteAddress,
    });
    expect(verify.statusCode, JSON.stringify(verify.json())).toBe(200);
    const token = verify.json().accessToken as string;
    const mine = await app.inject({ method: 'GET', url: '/me/memberships', headers: { authorization: 'Bearer ' + token } });
    return { token, orgId: mine.json().data[0].organizationId as string };
  }

  it('procurement documents persist through Kysely repositories in PostgreSQL', async () => {
    const buyer = await login();
    const supplier = await login();
    const buyerHeaders = { authorization: 'Bearer ' + buyer.token, 'x-organization-id': buyer.orgId };
    const supplierHeaders = { authorization: 'Bearer ' + supplier.token, 'x-organization-id': supplier.orgId };

    const rfq = await app.inject({
      method: 'POST', url: '/rfqs', headers: buyerHeaders,
      payload: {
        code: 'RFQ-' + suffix, sourceOrganizationId: supplier.orgId, notes: 'نیاز به طلای ۱۸ عیار',
        lines: [{ skuId: 'sku-1', quantity: '3' }],
      },
    });
    expect(rfq.statusCode, JSON.stringify(rfq.json())).toBe(201);
    const rfqId = rfq.json().data.id as string;
    const submitted = await app.inject({ method: 'POST', url: `/rfqs/${rfqId}/submit`, headers: buyerHeaders });
    expect(submitted.statusCode, JSON.stringify(submitted.json())).toBe(200);
    expect(submitted.json().data.status).toBe('submitted');

    const supplierView = await app.inject({ method: 'GET', url: `/rfqs/${rfqId}`, headers: supplierHeaders });
    expect(supplierView.statusCode, JSON.stringify(supplierView.json())).toBe(200);
    const rfqList = await app.inject({ method: 'GET', url: '/rfqs?limit=5', headers: buyerHeaders });
    expect(rfqList.statusCode, JSON.stringify(rfqList.json())).toBe(200);
    expect(rfqList.json().total).toBeGreaterThanOrEqual(1);

    const quotation = await app.inject({
      method: 'POST', url: `/rfqs/${rfqId}/quotations`, headers: supplierHeaders,
      payload: {
        code: 'QT-' + suffix, terms: 'تحویل ۷ روزه', validUntil: '2027-01-31T00:00:00.000Z',
        lines: [{ skuId: 'sku-1', quantity: '3', unitPriceRial: '50000000' }],
      },
    });
    expect(quotation.statusCode, JSON.stringify(quotation.json())).toBe(201);
    const quotationId = quotation.json().data.id as string;

    const issued = await app.inject({ method: 'POST', url: `/quotations/${quotationId}/accept`, headers: buyerHeaders });
    expect(issued.statusCode, JSON.stringify(issued.json())).toBe(200);
    expect(issued.json().data.status).toBe('accepted');

    const po = await app.inject({
      method: 'POST', url: '/purchase-orders', headers: buyerHeaders,
      payload: { code: 'PO-' + suffix, supplierOrganizationId: supplier.orgId, sourceQuotationId: quotationId },
    });
    expect(po.statusCode, JSON.stringify(po.json())).toBe(201);
    const poId = po.json().data.id as string;

    const poSubmitted = await app.inject({ method: 'POST', url: `/purchase-orders/${poId}/submit`, headers: buyerHeaders });
    expect(poSubmitted.statusCode, JSON.stringify(poSubmitted.json())).toBe(200);
    const poAccepted = await app.inject({
      method: 'POST', url: `/purchase-orders/${poId}/status`, headers: supplierHeaders,
      payload: { to: 'accepted' },
    });
    expect(poAccepted.statusCode, JSON.stringify(poAccepted.json())).toBe(200);

    const lineId = (poAccepted.json().data.lines as Array<{ lineId: string }>)[0]!.lineId;
    const receipt = await app.inject({
      method: 'POST', url: `/purchase-orders/${poId}/receipts`, headers: supplierHeaders,
      payload: { lineId, quantity: '3', unitPriceRial: '50000000', notes: 'دریافت کامل' },
    });
    expect(receipt.statusCode, JSON.stringify(receipt.json())).toBe(201);
    expect(receipt.json().data.receipts).toHaveLength(1);

    const fetchedPo = await app.inject({ method: 'GET', url: `/purchase-orders/${poId}`, headers: buyerHeaders });
    expect(fetchedPo.statusCode, JSON.stringify(fetchedPo.json())).toBe(200);
    expect(fetchedPo.json().data.receipts).toHaveLength(1);

    const changeRequest = await app.inject({
      method: 'POST', url: `/purchase-orders/${poId}/change-requests`, headers: buyerHeaders,
      payload: { reason: 'تغییر مقدار', lines: [{ skuId: 'sku-1', quantity: '2', unitPriceRial: '50000000' }] },
    });
    expect(changeRequest.statusCode, JSON.stringify(changeRequest.json())).toBe(201);
    const crList = await app.inject({
      method: 'GET', url: `/change-requests?purchaseOrderId=${poId}`, headers: buyerHeaders,
    });
    expect(crList.statusCode, JSON.stringify(crList.json())).toBe(200);
    expect(crList.json().total).toBe(1);

    const salesOrders = await app.inject({ method: 'GET', url: '/sales-orders', headers: supplierHeaders });
    expect(salesOrders.statusCode, JSON.stringify(salesOrders.json())).toBe(200);
    expect(salesOrders.json().total).toBeGreaterThanOrEqual(1);

    // شواهد پایداری در PostgreSQL.
    const rfqRow = await db.selectFrom('rfqs').select('id').where('id', '=', rfqId).execute();
    const poRow = await db.selectFrom('purchase_orders').select('id').where('id', '=', poId).execute();
    const receiptRows = await db.selectFrom('purchase_order_receipts').select('id')
      .where('purchase_order_id', '=', poId).execute();
    expect(rfqRow).toHaveLength(1);
    expect(poRow).toHaveLength(1);
    expect(receiptRows).toHaveLength(1);
  });
  it('production and QC lifecycle persists through Kysely repositories in PostgreSQL', async () => {
    const who = await login();
    const h = { authorization: 'Bearer ' + who.token, 'x-organization-id': who.orgId };
    const post = (url: string, payload: Record<string, unknown> = {}) =>
      app.inject({ method: 'POST', url, headers: h, payload });
    const get = (url: string) => app.inject({ method: 'GET', url, headers: h });
    const created = '2026-01-01T00:00:00.000Z';

    const karigar = await post('/karigars', {
      code: 'KG-' + suffix, name: 'استاد رضا', type: 'karigar', skills: ['casting', 'polishing'],
    });
    expect(karigar.statusCode, karigar.body).toBe(201);
    const karigarId = karigar.json().data.id as string;

    const bom = await post('/boms', {
      productId: 'prod-1', version: 1, validFrom: created, createdBy: 'user-1',
      components: [{ componentId: 'gold', quantity: '2', unit: 'g', scrapRate: '0.02' }],
    });
    expect(bom.statusCode, bom.body).toBe(201);
    const bomId = bom.json().data.id as string;

    const routing = await post('/routings', {
      productId: 'prod-1', version: 1, validFrom: created, createdBy: 'user-1',
      operations: [
        { sequence: 1, operationType: 'casting', workCenterId: 'wc-1', standardMinutes: '30', setupMinutes: '5' },
        { sequence: 2, operationType: 'polishing', workCenterId: 'wc-2', standardMinutes: '20', setupMinutes: '0' },
      ],
    });
    expect(routing.statusCode, routing.body).toBe(201);
    const routingId = routing.json().data.id as string;

    const po = await post('/production-orders', {
      code: 'PRD-' + suffix, productId: 'prod-1', quantity: '5', requestedDate: '2026-12-25T00:00:00.000Z',
    });
    expect(po.statusCode, po.body).toBe(201);
    const poId = po.json().data.id as string;
    const released = await post(`/production-orders/${poId}/release`, {
      bomVersionId: bomId, routingVersionId: routingId,
    });
    expect(released.statusCode, released.body).toBe(200);
    expect(released.json().data.status).toBe('released');

    const wo = await post(`/production-orders/${poId}/work-orders`, { code: 'WO-' + suffix });
    expect(wo.statusCode, wo.body).toBe(201);
    const woId = wo.json().data.id as string;
    expect(wo.json().data.operations).toHaveLength(2);
    expect((await post(`/work-orders/${woId}/release`)).statusCode).toBe(200);
    for (const seq of [1, 2]) {
      const assigned = await post(`/work-orders/${woId}/operations/${seq}/assign`, { karigarId });
      expect(assigned.statusCode, assigned.body).toBe(201);
      const started = await post(`/work-orders/${woId}/operations/${seq}/status`, { to: 'in_progress' });
      expect(started.statusCode, started.body).toBe(200);
      const done = await post(`/work-orders/${woId}/operations/${seq}/status`, { to: 'completed' });
      expect(done.statusCode, done.body).toBe(200);
    }
    const woDone = await get(`/work-orders/${woId}`);
    expect(woDone.json().data.status).toBe('completed');

    const ticket = await post(`/work-orders/${woId}/job-tickets`, { code: 'JT-' + suffix, karigarId });
    expect(ticket.statusCode, ticket.body).toBe(201);
    const ticketId = ticket.json().data.id as string;
    const issued = await post(`/job-tickets/${ticketId}/material-issue`, { materialId: 'gold', quantity: '10' });
    expect(issued.statusCode, issued.body).toBe(201);
    expect(issued.json().data.lines).toHaveLength(1);
    const closedTicket = await post(`/job-tickets/${ticketId}/close`, { reason: 'پایان کار' });
    expect(closedTicket.statusCode, closedTicket.body).toBe(200);

    const qc = await post(`/work-orders/${woId}/qc`, {
      quantity: '5', disposition: 'accepted', inspectedBy: 'qa-1', notes: 'سالم',
    });
    expect(qc.statusCode, qc.body).toBe(201);
    const qcId = qc.json().data.id as string;

    const fgKey = 'FG-' + suffix;
    const fg = await post(`/work-orders/${woId}/finished-goods-receipt`, { qcRecordId: qcId, idempotencyKey: fgKey });
    expect(fg.statusCode, fg.body).toBe(201);
    const replay = await post(`/work-orders/${woId}/finished-goods-receipt`, { qcRecordId: qcId, idempotencyKey: fgKey });
    expect(replay.json().data.id).toBe(fg.json().data.id);

    const orders = await get('/production-orders?limit=10');
    expect(orders.json().total).toBeGreaterThanOrEqual(1);
    const karigars = await get('/karigars?skill=polishing');
    expect(karigars.json().data.total).toBeGreaterThanOrEqual(1);
    expect(karigars.json().data.items[0].skills).toContain('polishing');
    const audit = await db.selectFrom('production_audit_entries').select('id')
      .where('entity_id', '=', woId).execute();
    expect(audit.length).toBeGreaterThanOrEqual(1);
    const fgRows = await db.selectFrom('finished_goods_receipts').select('id')
      .where('idempotency_key', '=', fgKey).execute();
    expect(fgRows).toHaveLength(1);
  });
});
