/**
 * تست routeهای سفارش مصرف‌کننده (in-memory، از مسیر واقعی buildApp):
 * ثبت سفارش، پرداخت idempotent، تأیید دریافت، لغو و جداسازی بین کاربران.
 */

import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import type { Env } from './env.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgres://user:pass@localhost:5432/jip',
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

type App = Awaited<ReturnType<typeof buildApp>>;

interface Actor {
  userId: string;
  orgId: string;
  headers: Record<string, string>;
}

async function actor(app: App, phone: string): Promise<Actor> {
  const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone } });
  const code = req.json().devCode as string;
  const verify = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code } });
  const token = verify.json().accessToken as string;
  const userId = verify.json().userId as string;
  const mine = await app.inject({ method: 'GET', url: '/me/memberships', headers: { authorization: 'Bearer ' + token } });
  const orgId = mine.json().data[0].organizationId as string;
  return { userId, orgId, headers: { authorization: 'Bearer ' + token, 'x-organization-id': orgId } };
}

const items = [
  { name: 'انگشتر طلا', unitPriceRial: '15000000', quantity: 2 },
  { name: 'زنجیر', unitPriceRial: '8000000', quantity: 1, skuId: 'sku-9' },
];

describe('consumer orders routes', () => {
  it('places, pays (idempotent replay), fulfills and lists orders', async () => {
    const app = await buildApp({ env: testEnv });
    await app.ready();
    const buyer = await actor(app, '09121110001');
    const seller = await actor(app, '09121110002');

    const placed = await app.inject({
      method: 'POST', url: '/consumer-orders', headers: buyer.headers,
      payload: { sellerOrgId: seller.orgId, items },
    });
    expect(placed.statusCode).toBe(201);
    const order = placed.json().data;
    expect(order.status).toBe('pending_payment');
    expect(order.totalRial).toBe('38000000');
    expect(order.consumerId).toBe(buyer.userId);

    // پرداخت درگاه بدون کد پیگیری → 400
    const badPay = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/pay`, headers: buyer.headers,
      payload: { method: 'gateway' },
    });
    expect(badPay.statusCode).toBe(422);

    // مرجع جعلی که در درگاه intent ندارد → هرگز سفارش را paid نمی‌کند
    const forged = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/pay`, headers: buyer.headers,
      payload: { method: 'gateway', paymentRef: 'GW-FORGED' },
    });
    expect(forged.statusCode).toBe(422);
    expect(forged.json().error.code).toBe('PAYMENT_VERIFICATION_FAILED');
    const stillPending = await app.inject({
      method: 'GET', url: `/consumer-orders/${order.id}`, headers: buyer.headers,
    });
    expect(stillPending.json().data.status).toBe('pending_payment');

    // پرداخت با مرجع ساخته‌شده در درگاه و تأیید سمت سرور
    const intent = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/payment-intent`, headers: buyer.headers,
    });
    expect(intent.statusCode).toBe(201);
    const gatewayRef = intent.json().data.gatewayRef as string;
    expect(gatewayRef).toMatch(/^fake_/);

    const paid = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/pay`, headers: buyer.headers,
      payload: { method: 'gateway', paymentRef: gatewayRef },
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json().data.order.status).toBe('paid');
    expect(paid.json().data.order.paymentRef).toBe(gatewayRef);
    expect(paid.json().data.replayed).toBe(false);

    // ارسال دوباره با همان کد پیگیری → همان نتیجه، بدون خطا
    const replay = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/pay`, headers: buyer.headers,
      payload: { method: 'gateway', paymentRef: gatewayRef },
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().data.replayed).toBe(true);
    expect(replay.json().data.order.paidAt).toBe(paid.json().data.order.paidAt);

    // پرداخت با کد پیگیری متفاوت → 409
    const conflict = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/pay`, headers: buyer.headers,
      payload: { method: 'gateway', paymentRef: 'GW-OTHER' },
    });
    expect(conflict.statusCode).toBe(409);

    // لغو سفارش پرداخت‌شده → 409
    const cancelPaid = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/cancel`, headers: buyer.headers, payload: {},
    });
    expect(cancelPaid.statusCode).toBe(409);

    const fulfilled = await app.inject({
      method: 'POST', url: `/consumer-orders/${order.id}/fulfill`, headers: buyer.headers,
    });
    expect(fulfilled.statusCode).toBe(200);
    expect(fulfilled.json().data.status).toBe('fulfilled');

    const list = await app.inject({ method: 'GET', url: '/consumer-orders', headers: buyer.headers });
    expect(list.statusCode).toBe(200);
    expect(list.json().data).toHaveLength(1);
    expect(list.json().data[0].status).toBe('fulfilled');
  });

  it('cancels a pending order and rejects paying it afterwards', async () => {
    const app = await buildApp({ env: testEnv });
    await app.ready();
    const buyer = await actor(app, '09121110003');
    const placed = await app.inject({
      method: 'POST', url: '/consumer-orders', headers: buyer.headers,
      payload: { sellerOrgId: '00000000-0000-4000-8000-000000000001', items, number: 'CO-CANCEL-1' },
    });
    expect(placed.statusCode).toBe(201);
    const id = placed.json().data.id as string;

    const dup = await app.inject({
      method: 'POST', url: '/consumer-orders', headers: buyer.headers,
      payload: { sellerOrgId: '00000000-0000-4000-8000-000000000001', items, number: 'CO-CANCEL-1' },
    });
    expect(dup.statusCode).toBe(409);

    const cancelled = await app.inject({
      method: 'POST', url: `/consumer-orders/${id}/cancel`, headers: buyer.headers,
      payload: { reason: 'انصراف مشتری' },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().data.status).toBe('cancelled');
    expect(cancelled.json().data.cancelReason).toBe('انصراف مشتری');

    const pay = await app.inject({
      method: 'POST', url: `/consumer-orders/${id}/pay`, headers: buyer.headers,
      payload: { method: 'gateway', paymentRef: 'GW-NO' },
    });
    expect(pay.statusCode).toBe(409);
  });

  it('keeps orders private per consumer and requires authentication', async () => {
    const app = await buildApp({ env: testEnv });
    await app.ready();
    const first = await actor(app, '09121110004');
    const second = await actor(app, '09121110005');

    const placed = await app.inject({
      method: 'POST', url: '/consumer-orders', headers: first.headers,
      payload: { sellerOrgId: '00000000-0000-4000-8000-000000000002', items },
    });
    const orderId = placed.json().data.id as string;

    // توکن دوم عضو سازمان اول نیست → 403 کنترل دسترسی
    const crossOrg = await app.inject({
      method: 'GET', url: `/consumer-orders/${orderId}`,
      headers: { ...second.headers, 'x-organization-id': first.orgId },
    });
    expect(crossOrg.statusCode).toBe(403);

    // بدون توکن → 401
    const anonymous = await app.inject({
      method: 'POST', url: '/consumer-orders',
      headers: { 'x-organization-id': first.orgId },
      payload: { sellerOrgId: '00000000-0000-4000-8000-000000000002', items },
    });
    expect(anonymous.statusCode).toBe(401);

    // بدون هدر سازمان → 400
    const noOrg = await app.inject({
      method: 'GET', url: '/consumer-orders', headers: { authorization: first.headers.authorization! },
    });
    expect(noOrg.statusCode).toBe(400);

    // بدنه نامعتبر → 400
    const invalid = await app.inject({
      method: 'POST', url: '/consumer-orders', headers: first.headers,
      payload: { sellerOrgId: 's1', items: [{ name: 'x', unitPriceRial: 'abc', quantity: 1 }] },
    });
    expect(invalid.statusCode).toBe(400);
  });
});
