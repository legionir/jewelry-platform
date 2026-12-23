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
    return '0919' + tail.slice(0, 6) + String(phoneSeq);
  }

  async function login(): Promise<{ token: string; orgId: string }> {
    const phone = nextPhone();
    const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone } });
    expect(req.statusCode, JSON.stringify(req.json())).toBe(200);
    const verify = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone, code: req.json().devCode as string },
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
});
