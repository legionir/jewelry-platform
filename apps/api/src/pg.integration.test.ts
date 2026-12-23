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
import { createKyselyOutboxRepository } from './contexts/outbox/infrastructure/kysely.repositories.js';
import { processOutbox } from './contexts/outbox/application/process-outbox.js';
import { systemClock } from './contexts/memberships/application/ports.js';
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

  it('catalog & parties CRUD through Kysely repositories', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };

    const fam = await app.inject({
      method: 'POST',
      url: '/catalog/families',
      headers,
      payload: { code: 'FAM-' + suffix, name: 'خانواده تست ' + suffix },
    });
    expect(fam.statusCode, JSON.stringify(fam.json())).toBe(201);
    const familyId = fam.json().id as string;

    const list = await app.inject({ method: 'GET', url: '/catalog/families', headers });
    expect(list.statusCode, JSON.stringify(list.json())).toBe(200);
    const families = list.json().items as Array<{ id: string }>;
    expect(families.some((f) => f.id === familyId)).toBe(true);

    const party = await app.inject({
      method: 'POST',
      url: '/parties',
      headers,
      payload: { organizationId: orgId, type: 'customer', name: 'مشتری تست ' + suffix, phone: '09120000001' },
    });
    expect(party.statusCode, JSON.stringify(party.json())).toBe(201);
    const partyId = party.json().id as string;
    const one = await app.inject({ method: 'GET', url: '/parties/' + partyId, headers });
    expect(one.statusCode, JSON.stringify(one.json())).toBe(200);
    expect(one.json().id).toBe(partyId);
  });

  it('billing: plan, subscription, invoice, payment callback persist in PostgreSQL', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };

    const plan = await app.inject({
      method: 'POST',
      url: '/plans',
      headers,
      payload: { code: 'PLAN-' + suffix, name: 'پلن تست', priceRial: 1000000, billingCycle: 'monthly', trialDays: 0 },
    });
    expect(plan.statusCode, JSON.stringify(plan.json())).toBe(201);
    const planId = plan.json().id as string;

    const sub = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/subscription`,
      headers,
      payload: { planId },
    });
    expect(sub.statusCode, JSON.stringify(sub.json())).toBe(200);
    const subscriptionId = sub.json().id as string;

    const inv = await app.inject({
      method: 'POST',
      url: '/invoices',
      headers,
      payload: { organizationId: orgId, subscriptionId, amountRial: 1000000 },
    });
    expect(inv.statusCode, JSON.stringify(inv.json())).toBe(200);
    const invoiceId = inv.json().id as string;

    const listed = await app.inject({
      method: 'GET',
      url: `/invoices?organizationId=${orgId}&limit=10&offset=0`,
      headers,
    });
    expect(listed.statusCode, JSON.stringify(listed.json())).toBe(200);
    expect((listed.json() as Array<{ id: string }>).some((i) => i.id === invoiceId)).toBe(true);

    const paid = await app.inject({ method: 'POST', url: `/invoices/${invoiceId}/pay`, headers });
    expect(paid.statusCode, JSON.stringify(paid.json())).toBe(200);
    const gatewayRef = paid.json().gatewayRef as string;
    expect(gatewayRef).toMatch(/^fake_/);

    const callback = await app.inject({ method: 'POST', url: '/payments/callback', headers, payload: { gatewayRef } });
    expect(callback.statusCode, JSON.stringify(callback.json())).toBe(200);

    const after = await app.inject({ method: 'GET', url: '/invoices/' + invoiceId, headers });
    expect(after.statusCode, JSON.stringify(after.json())).toBe(200);
    expect(after.json().status).toBe('paid');
  });

  it('pricing lists/rules, documents templates persist in PostgreSQL', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };

    const list = await app.inject({
      method: 'POST', url: '/pricing/lists', headers,
      payload: { code: 'PL-' + suffix, name: 'لیست تست ' + suffix },
    });
    expect(list.statusCode, JSON.stringify(list.json())).toBe(201);
    const listId = (list.json().data?.id ?? list.json().id) as string;

    const rule = await app.inject({
      method: 'POST', url: `/pricing/lists/${listId}/rules`, headers,
      payload: { skuId: 'SKU-PG-1', unitPriceRial: '15000000', effectiveFrom: new Date(Date.now() - 60_000).toISOString() },
    });
    expect(rule.statusCode, JSON.stringify(rule.json())).toBe(201);

    const listed = await app.inject({ method: 'GET', url: '/pricing/lists', headers });
    expect(listed.statusCode, JSON.stringify(listed.json())).toBe(200);
    expect(JSON.stringify(listed.json())).toContain('PL-' + suffix);

    const snap = await app.inject({
      method: 'GET', url: `/pricing/snapshot?priceListId=${listId}&skuId=SKU-PG-1`, headers,
    });
    expect(snap.statusCode, JSON.stringify(snap.json())).toBe(200);
    expect(snap.json().data.unitPriceRial ?? snap.json().unitPriceRial).toBe('15000000');

    const tpl = await app.inject({
      method: 'POST', url: '/documents/templates', headers,
      payload: { code: 'TPL-' + suffix, name: 'قالب تست ' + suffix },
    });
    expect(tpl.statusCode, JSON.stringify(tpl.json())).toBe(201);
    const templates = await app.inject({ method: 'GET', url: '/documents/templates', headers });
    expect(templates.statusCode, JSON.stringify(templates.json())).toBe(200);
    expect(JSON.stringify(templates.json())).toContain('TPL-' + suffix);
  });

  it('outbox: message persisted in PostgreSQL and processed to sent by worker use case', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };

    const created = await app.inject({
      method: 'POST', url: '/outbox-messages', headers,
      payload: { organization_id: orgId, topic: 'pg.test', event_type: 'pg.test.created', payload: { n: 1 }, available_at: new Date(Date.now() - 1000).toISOString() },
    });
    expect(created.statusCode, JSON.stringify(created.json())).toBe(201);
    const messageId = created.json().messageId as string;

    const repo = createKyselyOutboxRepository(db);
    const sentIds: string[] = [];
    const result = await processOutbox({
      outboxRepository: repo, clock: systemClock,
      sendMessage: async (m) => { sentIds.push(m.id); },
      baseRetryDelayMs: 1000, maxRetryDelayMs: 2000,
    });
    expect(result.sent).toBeGreaterThanOrEqual(1);
    expect(sentIds).toContain(messageId);
    const after = await repo.findById(messageId);
    expect(after?.status).toBe('sent');
    expect(after?.processedAt).not.toBeNull();
  });

  it('billing lifecycle: due trial expires in PostgreSQL via Kysely listDueForLifecycle + run endpoint', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };

    const plan = await app.inject({
      method: 'POST', url: '/plans', headers,
      payload: { code: 'LIFE-' + suffix, name: 'پلن چرخه', priceRial: 500000, billingCycle: 'monthly', trialDays: 0 },
    });
    expect(plan.statusCode, JSON.stringify(plan.json())).toBe(201);
    const sub = await app.inject({
      method: 'POST', url: `/organizations/${orgId}/subscription`, headers, payload: { planId: plan.json().id },
    });
    expect(sub.statusCode, JSON.stringify(sub.json())).toBe(200);
    expect(sub.json().status).toBe('trial');

    const forbidden = await app.inject({ method: 'POST', url: '/billing/lifecycle/run', headers });
    expect(forbidden.statusCode).toBe(403);

    const run = await app.inject({
      method: 'POST', url: '/billing/lifecycle/run',
      headers: { ...headers, 'x-platform-key': 'dev-platform-key' },
      payload: { limit: 500 },
    });
    expect(run.statusCode, JSON.stringify(run.json())).toBe(200);
    expect(run.json().updated).toBeGreaterThanOrEqual(1);
    expect(run.json().expired).toBeGreaterThanOrEqual(1);

    const after = await app.inject({ method: 'GET', url: `/organizations/${orgId}/subscription`, headers });
    expect(after.statusCode, JSON.stringify(after.json())).toBe(200);
    expect(after.json().status).toBe('expired');
  });

  it('billing phase 7: change-plan proration, cancel at period end, renewals run and revenue report in PostgreSQL', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };
    const platformHeaders = { ...headers, 'x-platform-key': 'dev-platform-key' };

    const basic = await app.inject({
      method: 'POST', url: '/plans', headers,
      payload: { code: 'P7A-' + suffix, name: 'پایه فاز ۷', priceRial: 1000000, billingCycle: 'monthly', trialDays: 0 },
    });
    expect(basic.statusCode, JSON.stringify(basic.json())).toBe(201);
    const pro = await app.inject({
      method: 'POST', url: '/plans', headers,
      payload: { code: 'P7B-' + suffix, name: 'حرفه‌ای فاز ۷', priceRial: 3000000, billingCycle: 'monthly', trialDays: 0 },
    });
    expect(pro.statusCode, JSON.stringify(pro.json())).toBe(201);

    const sub = await app.inject({
      method: 'POST', url: `/organizations/${orgId}/subscription`, headers,
      payload: { planId: basic.json().id, startAsTrial: false },
    });
    expect(sub.statusCode, JSON.stringify(sub.json())).toBe(200);
    expect(sub.json().status).toBe('active');

    const changed = await app.inject({
      method: 'POST', url: `/organizations/${orgId}/subscription/change-plan`, headers,
      payload: { planId: pro.json().id },
    });
    expect(changed.statusCode, JSON.stringify(changed.json())).toBe(200);
    expect(changed.json().subscription.planId).toBe(pro.json().id);
    expect(changed.json().invoice.amountRial).toBeGreaterThan(1_900_000);
    expect(changed.json().invoice.amountRial).toBeLessThanOrEqual(2_000_000);

    const cancelAtEnd = await app.inject({
      method: 'POST', url: `/organizations/${orgId}/subscription/cancel`, headers,
      payload: { atPeriodEnd: true },
    });
    expect(cancelAtEnd.statusCode, JSON.stringify(cancelAtEnd.json())).toBe(200);
    expect(cancelAtEnd.json().status).toBe('active');
    expect(cancelAtEnd.json().cancelAtPeriodEnd).toBe(true);

    const forbidden = await app.inject({ method: 'POST', url: '/billing/renewals/run', headers });
    expect(forbidden.statusCode).toBe(403);
    const renewals = await app.inject({
      method: 'POST', url: '/billing/renewals/run', headers: platformHeaders,
      payload: { reminderDays: 7, limit: 500 },
    });
    expect(renewals.statusCode, JSON.stringify(renewals.json())).toBe(200);
    expect(Array.isArray(renewals.json().reminders)).toBe(true);

    const revenue = await app.inject({ method: 'GET', url: '/billing/revenue', headers: platformHeaders });
    expect(revenue.statusCode, JSON.stringify(revenue.json())).toBe(200);
    expect(revenue.json().mrrRial).toBeGreaterThanOrEqual(3_000_000);
    expect(revenue.json().outstandingRial).toBeGreaterThanOrEqual(1_000_000);
  });
  it('gold ledger & inventory persist through Kysely repositories in PostgreSQL', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };
    const plan = await app.inject({
      method: 'POST', url: '/plans', headers,
      payload: { code: 'INV-' + suffix, name: 'پلن موجودی', priceRial: 500000, billingCycle: 'monthly', trialDays: 0 },
    });
    expect(plan.statusCode, JSON.stringify(plan.json())).toBe(201);
    const sub = await app.inject({
      method: 'POST', url: `/organizations/${orgId}/subscription`, headers,
      payload: { planId: plan.json().id, startAsTrial: false },
    });
    expect(sub.statusCode, JSON.stringify(sub.json())).toBe(200);

    const account = await app.inject({
      method: 'POST', url: '/metal-accounts', headers,
      payload: { code: 'gold-' + suffix, name: 'حساب طلای اصلی', metal: 'gold', fineness: 995 },
    });
    expect(account.statusCode, JSON.stringify(account.json())).toBe(201);
    const accountId = account.json().data.id as string;

    const movement = await app.inject({
      method: 'POST', url: `/metal-accounts/${accountId}/movements`, headers,
      payload: {
        direction: 'credit', weightG: '10.5', fineness: 995, reason: 'opening',
        referenceType: 'manual', referenceId: 'manual-' + suffix, postedBy: 'system',
      },
    });
    expect(movement.statusCode, JSON.stringify(movement.json())).toBe(201);
    const balance = await app.inject({ method: 'GET', url: `/metal-accounts/${accountId}/balance`, headers });
    expect(balance.statusCode, JSON.stringify(balance.json())).toBe(200);

    const warehouse = await app.inject({
      method: 'POST', url: '/warehouses', headers, payload: { code: 'wh-' + suffix, name: 'انبار اصلی' },
    });
    expect(warehouse.statusCode, JSON.stringify(warehouse.json())).toBe(201);
    const warehouseId = warehouse.json().data.id as string;

    const location = await app.inject({
      method: 'POST', url: `/warehouses/${warehouseId}/locations`, headers,
      payload: { code: 'loc-' + suffix, name: 'قفسه ۱' },
    });
    expect(location.statusCode, JSON.stringify(location.json())).toBe(201);
    const locationId = location.json().data.id as string;

    const lot = await app.inject({
      method: 'POST', url: '/lots', headers,
      payload: { skuId: 'sku-' + suffix, locationId, weightG: '25.000', fineness: 750 },
    });
    expect(lot.statusCode, JSON.stringify(lot.json())).toBe(201);
    const lotId = lot.json().data.id as string;

    const stockMovement = await app.inject({
      method: 'POST', url: `/lots/${lotId}/movements`, headers,
      payload: { direction: 'in', weightG: '25.000', reason: 'adjustment', referenceType: 'manual', referenceId: 'po-1' },
    });
    expect(stockMovement.statusCode, JSON.stringify(stockMovement.json())).toBe(201);

    const reservation = await app.inject({
      method: 'POST', url: `/lots/${lotId}/reserve`, headers,
      payload: { weightG: '5.000', referenceType: 'sales_order', referenceId: 'so-' + suffix },
    });
    expect(reservation.statusCode, JSON.stringify(reservation.json())).toBe(201);

    const level = await app.inject({ method: 'GET', url: `/lots/${lotId}/stock-level`, headers });
    expect(level.statusCode, JSON.stringify(level.json())).toBe(200);

    // شواهد پایداری: ردیف‌ها واقعاً در PostgreSQL هستند.
    const accounts = await db.selectFrom('metal_accounts').select('id').where('id', '=', accountId).execute();
    const movements = await db.selectFrom('metal_movements').select('id').where('account_id', '=', accountId).execute();
    const lots = await db.selectFrom('lots').select('id').where('id', '=', lotId).execute();
    const stockRows = await db.selectFrom('stock_movements').select('id').where('lot_id', '=', lotId).execute();
    expect(accounts).toHaveLength(1);
    expect(movements).toHaveLength(1);
    expect(lots).toHaveLength(1);
    expect(stockRows.length).toBeGreaterThanOrEqual(1);
  });
  it('financial accounting persists through Kysely repositories in PostgreSQL', async () => {
    const { token, orgId } = await login();
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': orgId };
    const codeSeed = String(parseInt(suffix, 36) % 90000 + 10000);
    const plan = await app.inject({
      method: 'POST', url: '/plans', headers,
      payload: { code: 'FIN-' + suffix, name: 'پلن مالی', priceRial: 500000, billingCycle: 'monthly', trialDays: 0 },
    });
    expect(plan.statusCode, JSON.stringify(plan.json())).toBe(201);
    const sub = await app.inject({
      method: 'POST', url: `/organizations/${orgId}/subscription`, headers,
      payload: { planId: plan.json().id, startAsTrial: false },
    });
    expect(sub.statusCode, JSON.stringify(sub.json())).toBe(200);

    const ensureAccount = async (code: string, name: string, type: string): Promise<string> => {
      const created = await app.inject({ method: 'POST', url: '/accounts', headers, payload: { code, name, type } });
      if (created.statusCode === 201) return created.json().data.id as string;
      expect([409, 422], JSON.stringify(created.json())).toContain(created.statusCode);
      const listed = await app.inject({ method: 'GET', url: '/accounts', headers });
      expect(listed.statusCode, JSON.stringify(listed.json())).toBe(200);
      const found = (listed.json().data as Array<{ id: string; code: string }>).find((a) => a.code === code);
      expect(found, 'account ' + code).toBeDefined();
      return found!.id;
    };
    // حساب‌های سیستمی لازم برای رسید/پرداخت (کدهای ثابت دامنه) + دو حساب آزمایشی.
    await ensureAccount('1000', 'صندوق', 'asset');
    await ensureAccount('1100', 'بانک', 'asset');
    await ensureAccount('1200', 'حساب‌های دریافتنی', 'asset');
    await ensureAccount('1300', 'حساب‌های پرداختنی', 'liability');
    const cash = await app.inject({
      method: 'POST', url: '/accounts', headers,
      payload: { code: '2' + codeSeed, name: 'صندوق شعبه', type: 'asset' },
    });
    expect(cash.statusCode, JSON.stringify(cash.json())).toBe(201);
    const revenue = await app.inject({
      method: 'POST', url: '/accounts', headers,
      payload: { code: '4' + codeSeed, name: 'درآمد فروش', type: 'revenue' },
    });
    expect(revenue.statusCode, JSON.stringify(revenue.json())).toBe(201);
    const accountList = await app.inject({ method: 'GET', url: '/accounts', headers });
    expect(accountList.json().data.length).toBeGreaterThanOrEqual(6);

    const entry = await app.inject({
      method: 'POST', url: '/journal-entries', headers,
      payload: {
        number: 'JE-' + suffix, date: '2026-12-23', description: 'فروش طلا',
        lines: [
          { accountId: cash.json().data.id, direction: 'debit', amountRial: '5000000', description: 'نقد' },
          { accountId: revenue.json().data.id, direction: 'credit', amountRial: '5000000', description: 'درآمد' },
        ],
      },
    });
    expect(entry.statusCode, JSON.stringify(entry.json())).toBe(201);
    const entryId = entry.json().data.id as string;

    const posted = await app.inject({
      method: 'POST', url: `/journal-entries/${entryId}/post`, headers, payload: { postedBy: 'user-1' },
    });
    expect(posted.statusCode, JSON.stringify(posted.json())).toBe(200);
    expect(posted.json().data.status).toBe('posted');

    const fetched = await app.inject({ method: 'GET', url: `/journal-entries/${entryId}`, headers });
    expect(fetched.statusCode, JSON.stringify(fetched.json())).toBe(200);
    expect(fetched.json().data.lines).toHaveLength(2);
    expect(fetched.json().data.date).toBe('2026-12-23');

    const reversed = await app.inject({
      method: 'POST', url: `/journal-entries/${entryId}/reverse`, headers, payload: { postedBy: 'user-1' },
    });
    expect(reversed.statusCode, JSON.stringify(reversed.json())).toBe(201);
    const list = await app.inject({ method: 'GET', url: '/journal-entries', headers });
    expect(list.json().data.length).toBeGreaterThanOrEqual(2);

    const partyId = 'party-' + suffix;
    const receipt = await app.inject({
      method: 'POST', url: '/receipts', headers,
      payload: {
        partyId, amountRial: '1500000', method: 'cheque', chequeNumber: 'CH-1',
        chequeDueDate: '2027-01-10', description: 'دریافت چک', postedBy: 'user-1',
        number: 'RC-' + suffix, date: '2026-12-23',
      },
    });
    expect(receipt.statusCode, JSON.stringify(receipt.json())).toBe(201);
    const payment = await app.inject({
      method: 'POST', url: '/payments', headers,
      payload: {
        partyId, amountRial: '700000', method: 'cash', description: 'پرداخت نقدی',
        postedBy: 'user-1', number: 'PY-' + suffix, date: '2026-12-23',
      },
    });
    expect(payment.statusCode, JSON.stringify(payment.json())).toBe(201);

    const ledger = await app.inject({ method: 'GET', url: `/parties/${partyId}/ledger`, headers });
    expect(ledger.statusCode, JSON.stringify(ledger.json())).toBe(200);
    const balance = await app.inject({ method: 'GET', url: `/parties/${partyId}/balance`, headers });
    expect(balance.statusCode, JSON.stringify(balance.json())).toBe(200);

    // شواهد پایداری در PostgreSQL.
    const entries = await db.selectFrom('journal_entries').select('id').where('id', '=', entryId).execute();
    const lines = await db.selectFrom('journal_lines').select('id').where('journal_entry_id', '=', entryId).execute();
    const receipts = await db.selectFrom('fa_receipts').select('id').where('party_id', '=', partyId).execute();
    const ledgerRows = await db.selectFrom('party_ledger_entries').select('id').where('party_id', '=', partyId).execute();
    expect(entries).toHaveLength(1);
    expect(lines).toHaveLength(2);
    expect(receipts).toHaveLength(1);
    expect(ledgerRows.length).toBeGreaterThanOrEqual(1);
  });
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
});
