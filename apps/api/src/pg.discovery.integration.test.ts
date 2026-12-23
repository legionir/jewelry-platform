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

  it('discovery seller profiles, inquiries, favorites and moderation persist through Kysely repositories', async () => {
    const who = await login();
    const h = { authorization: 'Bearer ' + who.token, 'x-organization-id': who.orgId };
    const consumer = { 'x-consumer-key': 'user-abc123', authorization: 'Bearer ' + who.token };
    const post = (url: string, payload: Record<string, unknown> = {}, headers: Record<string, string> = h) =>
      app.inject({ method: 'POST', url, headers, payload });

    const created = await app.inject({
      method: 'PUT', url: '/discovery/seller/profile', headers: h,
      payload: { displayName: 'فروشگاه طلای آزمون', city: 'تهران', bio: 'سازنده', capabilities: ['casting', 'Polishing'] },
    });
    expect(created.statusCode, created.body).toBe(200);
    expect(created.json().data.organizationId).toBe(who.orgId);
    expect(created.json().data.capabilities).toEqual(['casting', 'polishing']);

    const updated = await app.inject({
      method: 'PUT', url: '/discovery/seller/profile', headers: h,
      payload: { displayName: 'فروشگاه طلای آزمون ۲', city: 'تهران', capabilities: ['casting'] },
    });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(updated.json().data.displayName).toBe('فروشگاه طلای آزمون ۲');
    expect(updated.json().data.verified).toBe(false);

    const search = await app.inject({ method: 'GET', url: '/discovery/sellers?city=تهران&capability=casting&verified=false' });
    expect(search.statusCode, search.body).toBe(200);
    expect(search.json().data.some((p: { organizationId: string }) => p.organizationId === who.orgId)).toBe(true);

    const one = await app.inject({ method: 'GET', url: '/discovery/sellers/' + who.orgId });
    expect(one.statusCode, one.body).toBe(200);
    expect(one.json().data.displayName).toBe('فروشگاه طلای آزمون ۲');

    const inquiry = await post('/discovery/inquiries', {
      sellerOrganizationId: who.orgId, message: 'قیمت انگشتر؟', contact: '09120000000', consentGiven: true,
    }, consumer);
    expect(inquiry.statusCode, inquiry.body).toBe(201);
    const inquiryId = inquiry.json().data.id as string;

    const inbox = await app.inject({ method: 'GET', url: '/discovery/inquiries', headers: h });
    expect(inbox.statusCode, inbox.body).toBe(200);
    expect(inbox.json().total).toBe(1);

    const answered = await app.inject({
      method: 'POST', url: `/discovery/inquiries/${inquiryId}/answer`, headers: h, payload: { message: 'از ۵ میلیون' },
    });
    expect(answered.statusCode, answered.body).toBe(200);
    expect(answered.json().data.status).toBe('answered');
    const closed = await app.inject({ method: 'POST', url: `/discovery/inquiries/${inquiryId}/close`, headers: h });
    expect(closed.statusCode, closed.body).toBe(200);
    expect(closed.json().data.status).toBe('closed');

    const fav = await post('/discovery/favorites', { kind: 'seller', refId: who.orgId }, consumer);
    expect(fav.statusCode, fav.body).toBe(201);
    const favs = await app.inject({ method: 'GET', url: '/discovery/favorites', headers: consumer });
    expect(favs.statusCode, favs.body).toBe(200);
    expect(favs.json().total).toBe(1);
    const dup = await post('/discovery/favorites', { kind: 'seller', refId: who.orgId }, consumer);
    expect(dup.statusCode).toBe(409);
    const removed = await app.inject({
      method: 'DELETE', url: '/discovery/favorites?kind=seller&refId=' + who.orgId, headers: consumer,
    });
    expect(removed.statusCode, removed.body).toBe(200);
    const favsAfter = await app.inject({ method: 'GET', url: '/discovery/favorites', headers: consumer });
    expect(favsAfter.json().total).toBe(0);

    const report = await post('/discovery/moderation', {
      targetType: 'seller', targetOrgId: who.orgId, targetId: who.orgId, reason: 'اطلاعات نادرست',
    });
    expect(report.statusCode, report.body).toBe(201);
    const reportId = report.json().data.id as string;
    const reports = await app.inject({ method: 'GET', url: '/discovery/moderation', headers: h });
    expect(reports.statusCode, reports.body).toBe(200);
    expect(reports.json().total).toBe(1);
    const reviewed = await app.inject({
      method: 'POST', url: `/discovery/moderation/${reportId}/review`, headers: h, payload: { action: 'dismiss' },
    });
    expect(reviewed.statusCode, reviewed.body).toBe(200);
    expect(reviewed.json().data.status).toBe('dismissed');

    const sellerRow = await db.selectFrom('seller_profiles').select(['display_name', 'verified'])
      .where('organization_id', '=', who.orgId).executeTakeFirst();
    expect(sellerRow?.display_name).toBe('فروشگاه طلای آزمون ۲');
    expect(sellerRow?.verified).toBe(false);
    const inquiryRow = await db.selectFrom('inquiries').select(['status', 'consumer_key'])
      .where('id', '=', inquiryId).executeTakeFirst();
    expect(inquiryRow?.status).toBe('closed');
    expect(inquiryRow?.consumer_key).toBe('user-abc123');
    const favRows = await db.selectFrom('favorites').select('id')
      .where('consumer_key', '=', 'user-abc123').execute();
    expect(favRows).toHaveLength(0);
    const reportRow = await db.selectFrom('moderation_reports').select('status')
      .where('id', '=', reportId).executeTakeFirst();
    expect(reportRow?.status).toBe('dismissed');
  });
});
