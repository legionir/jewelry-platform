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
import { createDb, destroyDb, migrations, runMigrations, withTenant, type JipDb } from '@jip/database';
import { buildApp } from './app.js';
import type { Env } from './env.js';
import { KyselyNotificationRepository } from './contexts/notifications/infrastructure/kysely.repositories.js';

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
    if (process.env.PG_SKIP_MIGRATIONS !== '1') {
      await runMigrations(db, migrations);
    }
    app = await buildApp({ env: testEnv, db });
    await app.ready();
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await destroyDb(db);
  });

  let phoneSeq = 0;
  // پیشوند یکتا در هر پردازش/فایل تا فایل‌های PG که موازی اجرا می‌شوند شمارهٔ یکسان نسازند
  // (Date.now() در شروع هم‌زمان فایل‌ها یکسان می‌شد و OTP یکی روی دیگری می‌افتاد ⇒ OTP_INVALID).
  const phonePrefix = String((Math.floor(Math.random() * 10_000) + process.pid) % 10_000).padStart(4, '0');
  function nextPhone(): string {
    phoneSeq += 1;
    // ۱۱ رقم ثابت: ۰۹۱۹ + ۴ رقم یکتای پردازش + ۳ رقم شمارنده.
    return '0919' + phonePrefix + String(phoneSeq % 1000).padStart(3, '0');
  }

  async function login(): Promise<{ token: string; orgId: string }> {
    const phone = nextPhone();
    // هر ورود IP مجزا دارد تا محدودیت ۵ درخواست/دقیقه OTP روی یک IP فعال نشود.
    const remoteAddress = `10.${20 + (Number(phonePrefix) % 180)}.${Math.floor(phoneSeq / 200)}.${(phoneSeq % 200) + 1}`;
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

  /** خواندن شواهد داخل context سازمان (نقش non-superuser بدون آن صفر ردیف می‌بیند). */
  const inOrg = <T>(orgId: string, fn: (trx: JipDb) => Promise<T>): Promise<T> => withTenant(db, orgId, fn);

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
    const rfqRow = await inOrg(buyer.orgId, (trx) => trx.selectFrom('rfqs').select('id').where('id', '=', rfqId).execute());
    const poRow = await inOrg(supplier.orgId, (trx) => trx.selectFrom('purchase_orders').select('id')
      .where('id', '=', poId).execute());
    const receiptRows = await inOrg(supplier.orgId, (trx) => trx.selectFrom('purchase_order_receipts').select('id')
      .where('purchase_order_id', '=', poId).execute());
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
    const audit = await inOrg(who.orgId, (trx) => trx.selectFrom('production_audit_entries').select('id')
      .where('entity_id', '=', woId).execute());
    expect(audit.length).toBeGreaterThanOrEqual(1);
    const fgRows = await inOrg(who.orgId, (trx) => trx.selectFrom('finished_goods_receipts').select('id')
      .where('idempotency_key', '=', fgKey).execute());
    expect(fgRows).toHaveLength(1);
  });

  it('keifi trades, deliveries, POS and repair orders persist through Kysely repositories', async () => {
    const who = await login();
    const h = { authorization: 'Bearer ' + who.token, 'x-organization-id': who.orgId };
    const post = (url: string, payload: Record<string, unknown> = {}) =>
      app.inject({ method: 'POST', url, headers: h, payload });
    const get = (url: string) => app.inject({ method: 'GET', url, headers: h });

    const template = await post('/api/v1/keifi/trade-templates', {
      code: 'TT-' + suffix, title: 'قالب خرید طلا',
      fields: [{ name: 'note', type: 'text', required: false }],
    });
    expect(template.statusCode, template.body).toBe(201);
    const templateId = template.json().template.id as string;

    const trade = await post('/api/v1/keifi/trades', {
      template_id: templateId, title: 'معاملهٔ آزمایشی', declared_weight_g: '5.250',
      declared_fineness: 750, counterparty_user_id: 'customer-1',
    });
    expect(trade.statusCode, trade.body).toBe(201);
    const tradeId = trade.json().trade.id as string;

    const delivery = await post(`/api/v1/keifi/trades/${tradeId}/deliveries`, {
      weight_g: '5.250', fineness: 750,
    });
    expect(delivery.statusCode, delivery.body).toBe(201);
    const deliveryId = delivery.json().delivery.id as string;
    const confirmedDelivery = await post(`/api/v1/keifi/deliveries/${deliveryId}/confirm`, {
      confirmed_by_user_id: 'customer-1',
    });
    expect(confirmedDelivery.statusCode, confirmedDelivery.body).toBe(200);
    expect(confirmedDelivery.json().delivery.status).toBe('confirmed');

    const confirmedTrade = await post(`/api/v1/keifi/trades/${tradeId}/confirm`, {
      confirmed_by_user_id: 'customer-1',
    });
    expect(confirmedTrade.statusCode, confirmedTrade.body).toBe(200);
    expect(confirmedTrade.json().trade.status).toBe('confirmed');

    const pos = await post('/api/v1/keifi/pos/transactions', {
      type: 'conversion', total_amount: '1000', rate_snapshot: '50', reference_document_id: tradeId,
      items: [{ sku_id: 'sku-1', weight_g: '1', fineness: 750, quantity: 1, unit_amount: '1000' }],
    });
    expect(pos.statusCode, pos.body).toBe(201);
    const posList = await get('/api/v1/keifi/pos/transactions');
    expect(posList.json().total).toBeGreaterThanOrEqual(1);

    const repair = await post('/api/v1/keifi/repair-orders', {
      kind: 'repair', title: 'تعمیر انگشتر', description: 'سایز', weight_g: '2', fineness: 750,
      estimated_cost: '500', customer_id: 'customer-1',
    });
    expect(repair.statusCode, repair.body).toBe(201);
    const repairId = repair.json().order.id as string;
    const moved = await post(`/api/v1/keifi/repair-orders/${repairId}/transition`, { to: 'in_progress' });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(moved.json().order.status).toBe('in_progress');
    const repairs = await get('/api/v1/keifi/repair-orders');
    expect(repairs.json().items[0].status).toBe('in_progress');

    const tradeRow = await inOrg(who.orgId, (trx) => trx.selectFrom('trades').select(['id', 'status'])
      .where('id', '=', tradeId).executeTakeFirst());
    expect(tradeRow?.status).toBe('confirmed');
    const deliveryRows = await inOrg(who.orgId, (trx) => trx.selectFrom('deliveries').select('id')
      .where('trade_id', '=', tradeId).execute());
    expect(deliveryRows).toHaveLength(1);
    const repairRow = await inOrg(who.orgId, (trx) => trx.selectFrom('repair_orders').select('status')
      .where('id', '=', repairId).executeTakeFirst());
    expect(repairRow?.status).toBe('in_progress');
  });

  it('authorization approvals and role overrides persist through Kysely repositories', async () => {
    const who = await login();
    const h = { authorization: 'Bearer ' + who.token, 'x-organization-id': who.orgId };
    const post = (url: string, payload: Record<string, unknown> = {}) =>
      app.inject({ method: 'POST', url, headers: h, payload });
    const get = (url: string) => app.inject({ method: 'GET', url, headers: h });

    const requested = await post('/auth/approvals', {
      action: 'ledger:adjust', payload: { note: 'اصلاح آزمایشی' }, requestedBy: 'requester-1',
    });
    expect(requested.statusCode, requested.body).toBe(201);
    const approvalId = requested.json().data.id as string;
    expect(requested.json().data.status).toBe('pending');

    const pending = await get('/auth/approvals?status=pending');
    expect(pending.statusCode, pending.body).toBe(200);
    expect(pending.json().total).toBeGreaterThanOrEqual(1);

    const decided = await post(`/auth/approvals/${approvalId}/decide`, {
      decidedBy: 'approver-2', decision: 'approve', reason: 'تأیید آزمایشی',
    });
    expect(decided.statusCode, decided.body).toBe(200);
    expect(decided.json().data.status).toBe('approved');
    expect(decided.json().data.decidedBy).toBe('approver-2');

    const override = await app.inject({
      method: 'PUT', url: '/auth/roles/viewer/permissions', headers: h,
      payload: { permissionCode: 'catalog:read', effect: 'deny' },
    });
    expect(override.statusCode, override.body).toBe(200);
    const after = await get('/auth/roles/viewer/permissions');
    expect(after.statusCode, after.body).toBe(200);
    expect(after.json().data.permissions).not.toContain('catalog:read');

    const approvalRow = await inOrg(who.orgId, (trx) => trx.selectFrom('sensitive_approvals').select(['status', 'decided_by'])
      .where('id', '=', approvalId).executeTakeFirst());
    expect(approvalRow?.status).toBe('approved');
    expect(approvalRow?.decided_by).toBe('approver-2');
    const overrideRows = await inOrg(who.orgId, (trx) => trx.selectFrom('role_permissions').select(['role_code', 'effect'])
      .where('organization_id', '=', who.orgId).where('role_code', '=', 'viewer').execute());
    expect(overrideRows).toHaveLength(1);
    expect(overrideRows[0]?.effect).toBe('deny');
  });

  it('notifications persist and paginate/filter through Kysely repository', async () => {
    const who = await login();
    const h = { authorization: 'Bearer ' + who.token, 'x-organization-id': who.orgId };
    const repo = new KyselyNotificationRepository(db);
    const now = new Date();
    const personalId = crypto.randomUUID();
    const broadcastId = crypto.randomUUID();
    await repo.create({
      id: personalId, organizationId: who.orgId, userId: 'user-a', type: 'payment.received',
      title: 'پرداخت دریافت شد', body: 'متن اعلان', data: { amount: 1000 }, readAt: null, createdAt: now,
    });
    await repo.create({
      id: broadcastId, organizationId: who.orgId, userId: null, type: 'organization.announcement',
      title: 'اطلاعیه', body: 'متن اطلاعیه', data: {}, readAt: null, createdAt: now,
    });

    const mine = await app.inject({ method: 'GET', url: '/notifications?userId=user-a&limit=1', headers: h });
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().total).toBe(1);
    expect(mine.json().items[0].data.amount).toBe(1000);

    const all = await app.inject({ method: 'GET', url: '/notifications?limit=1&offset=1', headers: h });
    expect(all.json().total).toBe(2);
    expect(all.json().items).toHaveLength(1);

    const unread = await app.inject({ method: 'GET', url: '/notifications/unread-count?userId=user-a', headers: h });
    expect(unread.statusCode, unread.body).toBe(200);
    expect(unread.json().unreadCount).toBe(1);

    const read = await app.inject({ method: 'POST', url: `/notifications/${personalId}/read`, headers: h });
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json().notification.readAt).not.toBeNull();

    const afterRead = await app.inject({
      method: 'GET', url: '/notifications?userId=user-a&unreadOnly=true', headers: h,
    });
    expect(afterRead.json().total).toBe(0);

    const readAll = await app.inject({ method: 'POST', url: '/notifications/read-all?userId=user-b', headers: h });
    expect(readAll.statusCode, readAll.body).toBe(200);

    const row = await inOrg(who.orgId, (trx) => trx.selectFrom('notifications').select(['user_id', 'read_at'])
      .where('id', '=', personalId).executeTakeFirst());
    expect(row?.user_id).toBe('user-a');
    expect(row?.read_at).not.toBeNull();
  });

  it('compliance rulebooks and invoices persist and issue through Kysely repositories', async () => {
    const who = await login();
    const h = { authorization: 'Bearer ' + who.token, 'x-organization-id': who.orgId };
    const post = (url: string, payload: Record<string, unknown> = {}) =>
      app.inject({ method: 'POST', url, headers: h, payload });
    const get = (url: string) => app.inject({ method: 'GET', url, headers: h });

    const created = await post('/api/v1/compliance/rulebooks/versions', {
      code: 'RB-' + suffix, content: 'متن نسخهٔ اول',
    });
    expect(created.statusCode, created.body).toBe(201);
    const versionId = created.json().version.id as string;
    expect(created.json().version.status).toBe('draft');

    const active = await post(`/api/v1/compliance/rulebooks/versions/${versionId}/activate`, {
      effective_from: '2026-01-01T00:00:00.000Z',
    });
    expect(active.statusCode, active.body).toBe(200);
    expect(active.json().version.status).toBe('active');

    const fetched = await get(`/api/v1/compliance/rulebooks/versions/${versionId}`);
    expect(fetched.statusCode, fetched.body).toBe(200);
    expect(fetched.json().version.content).toBe('متن نسخهٔ اول');
    const listed = await get('/api/v1/compliance/rulebooks/versions?code=RB-' + suffix);
    expect(listed.json().versions).toHaveLength(1);

    const invoice = await post('/api/v1/compliance/invoices', {
      items: [{
        sku_id: 'sku-1', weight_g: '1', fineness: 750, rate_snapshot: '50',
        wage_amount: '10', tax_amount: '5', line_total: '65',
      }],
    });
    expect(invoice.statusCode, invoice.body).toBe(201);
    const invoiceId = invoice.json().invoice.id as string;
    expect(Number(invoice.json().invoice.total_amount)).toBe(65);

    const issued = await post(`/api/v1/compliance/invoices/${invoiceId}/issue`, {
      invoice_number: 'INV-' + suffix,
    });
    expect(issued.statusCode, issued.body).toBe(200);
    expect(issued.json().invoice.status).toBe('issued');
    expect(issued.json().invoice.invoice_number).toBe('INV-' + suffix);

    const readBack = await get(`/api/v1/compliance/invoices/${invoiceId}`);
    expect(readBack.statusCode, readBack.body).toBe(200);
    expect(readBack.json().invoice.items).toHaveLength(1);
    expect(Number(readBack.json().invoice.total_amount)).toBe(65);

    const rbRow = await inOrg(who.orgId, (trx) => trx.selectFrom('rulebook_versions').select('status')
      .where('id', '=', versionId).executeTakeFirst());
    expect(rbRow?.status).toBe('active');
    const invRow = await inOrg(who.orgId, (trx) => trx.selectFrom('compliance_invoices').select(['status', 'invoice_number'])
      .where('id', '=', invoiceId).executeTakeFirst());
    expect(invRow?.invoice_number).toBe('INV-' + suffix);
    const itemRows = await inOrg(who.orgId, (trx) => trx.selectFrom('compliance_invoice_items').select('id')
      .where('invoice_id', '=', invoiceId).execute());
    expect(itemRows).toHaveLength(1);
  });
});
