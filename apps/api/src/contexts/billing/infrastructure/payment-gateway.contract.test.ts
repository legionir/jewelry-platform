/**
 * Billing — تست قراردادی درگاه پرداخت HTTP و factory انتخاب درگاه.
 *
 * یک سرور HTTP محلی نقش ارائه‌دهنده را بازی می‌کند تا قرارداد واقعی سیم
 * (متد، مسیر، هدر Authorization، بدنهٔ JSON) و نگاشت خطاها به
 * PaymentGatewayUnavailableError (502، کد پایدار) اثبات شود.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  HttpPaymentGateway,
  createPaymentGateway,
} from './payment-gateway.js';
import { FakePaymentGateway } from './fake-payment-gateway.js';
import { initiatePaymentUseCase } from '../application/initiate-payment.js';
import { issueInvoiceUseCase } from '../application/issue-invoice.js';
import { createPlanUseCase } from '../application/create-plan.js';
import { createSubscriptionUseCase } from '../application/create-subscription.js';
import {
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from './in-memory.repositories.js';

interface Recorded {
  method: string;
  url: string;
  authorization: string | undefined;
  contentType: string | undefined;
  body: Record<string, unknown>;
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let text = '';
    req.on('data', (chunk) => {
      text += String(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(text) as Record<string, unknown>);
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

describe('قرارداد HttpPaymentGateway (billing)', () => {
  let server: Server;
  let baseUrl = '';
  const recorded: Recorded[] = [];
  let verifyBody: Record<string, unknown> = {};

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const url = req.url ?? '/';
      const body = req.method === 'POST' ? await readBody(req) : {};
      recorded.push({
        method: req.method ?? '',
        url,
        authorization: req.headers['authorization'] as string | undefined,
        contentType: req.headers['content-type'] as string | undefined,
        body,
      });
      if (url.startsWith('/slow/')) {
        return;
      }
      if (req.method === 'POST' && url.endsWith('/payment-intents')) {
        if (url.startsWith('/fail500/')) {
          sendJson(res, 503, { error: 'upstream' });
          return;
        }
        if (url.startsWith('/noref/')) {
          sendJson(res, 200, { redirectUrl: 'https://pay.example/x' });
          return;
        }
        sendJson(res, 200, { gatewayRef: 'gr-100', redirectUrl: 'https://pay.example/gr-100' });
        return;
      }
      if (req.method === 'POST' && url.endsWith('/payment-verify')) {
        verifyBody = body;
        if (url.startsWith('/badverify/')) {
          sendJson(res, 200, { succeeded: 'yes', paymentId: 9 });
          return;
        }
        sendJson(res, 200, { succeeded: true, paymentId: 'tx-9', amountRial: 120000 });
        return;
      }
      if (req.method === 'POST' && url.endsWith('/payment-refund')) {
        sendJson(res, 200, { ok: true });
        return;
      }
      sendJson(res, 404, { error: 'not found' });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = 'http://127.0.0.1:' + String(port);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('createPaymentIntent قرارداد سیم را رعایت می‌کند (POST/JSON/Bearer/بدنه)', async () => {
    recorded.length = 0;
    const gateway = new HttpPaymentGateway({
      provider: 'zarinpal',
      baseUrl,
      apiKey: 'secret-key',
    });
    const intent = await gateway.createPaymentIntent({
      id: 'inv-1',
      number: 'INV-1405-001',
      amountRial: 120000,
    });
    expect(intent).toEqual({
      gatewayRef: 'gr-100',
      redirectUrl: 'https://pay.example/gr-100',
    });
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({
      method: 'POST',
      url: '/payment-intents',
      authorization: 'Bearer secret-key',
      contentType: 'application/json',
      body: { invoiceId: 'inv-1', invoiceNumber: 'INV-1405-001', amountRial: 120000 },
    });
  });

  it('verifyPayment و refund قرارداد سیم را رعایت و پاسخ را نگاشت می‌کنند', async () => {
    recorded.length = 0;
    const gateway = new HttpPaymentGateway({ provider: 'idpay', baseUrl });
    const verified = await gateway.verifyPayment('gr-100');
    expect(verified).toEqual({ succeeded: true, paymentId: 'tx-9', amountRial: 120000 });
    expect(verifyBody).toEqual({ gatewayRef: 'gr-100' });
    expect(recorded[0]?.url).toBe('/payment-verify');
    expect(recorded[0]?.authorization).toBeUndefined();
    await gateway.refund('tx-9');
    expect(recorded[1]).toMatchObject({
      method: 'POST',
      url: '/payment-refund',
      body: { paymentId: 'tx-9' },
    });
  });

  it('پاسخ نامعتبر (بدون gatewayRef یا شکل غلط verify) خطای دامنه‌ای ۵۰۲ می‌دهد', async () => {
    const noRef = new HttpPaymentGateway({
      provider: 'zarinpal',
      baseUrl: baseUrl + '/noref',
    });
    await expect(
      noRef.createPaymentIntent({ id: 'i', number: 'n', amountRial: 1 }),
    ).rejects.toMatchObject({
      code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      statusCode: 502,
    });
    const badVerify = new HttpPaymentGateway({
      provider: 'zarinpal',
      baseUrl: baseUrl + '/badverify',
    });
    await expect(badVerify.verifyPayment('gr-1')).rejects.toMatchObject({
      code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      statusCode: 502,
    });
  });

  it('HTTP ناموفق و timeout به PAYMENT_GATEWAY_UNAVAILABLE (۵۰۲) نگاشت می‌شوند', async () => {
    const failing = new HttpPaymentGateway({
      provider: 'zarinpal',
      baseUrl: baseUrl + '/fail500',
    });
    await expect(
      failing.createPaymentIntent({ id: 'i', number: 'n', amountRial: 1000 }),
    ).rejects.toMatchObject({
      code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      statusCode: 502,
    });
    await expect(
      failing.createPaymentIntent({ id: 'i', number: 'n', amountRial: 1000 }),
    ).rejects.toThrowError(/HTTP 503/);
    const slow = new HttpPaymentGateway({
      provider: 'zarinpal',
      baseUrl: baseUrl + '/slow',
      timeoutMs: 40,
    });
    await expect(slow.verifyPayment('gr-1')).rejects.toMatchObject({
      code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      statusCode: 502,
    });
    await expect(slow.verifyPayment('gr-1')).rejects.toThrowError(/timeout/);
  });

  it('factory: fake پیش‌فرض فقط غیر-production، production با fake خطا، واقعی بدون baseUrl خطا', () => {
    expect(createPaymentGateway({})).toBeInstanceOf(FakePaymentGateway);
    expect(() => createPaymentGateway({ nodeEnv: 'production' })).toThrowError(
      /PAYMENT_PROVIDER=fake/,
    );
    expect(() => createPaymentGateway({ paymentProvider: 'zarinpal' })).toThrowError(
      /PAYMENT_PROVIDER_BASE_URL/,
    );
    expect(() => createPaymentGateway({ paymentProvider: 'weird' })).toThrowError(
      /ناشناخته/,
    );
    const real = createPaymentGateway({
      nodeEnv: 'production',
      paymentProvider: 'zarinpal',
      paymentBaseUrl: baseUrl,
      paymentApiKey: 'k',
    });
    expect(real).toBeInstanceOf(HttpPaymentGateway);
  });

  it('شکست درگاه در startPayment خطای دامنه‌ای می‌دهد و هیچ پرداخت نیمه‌کاره‌ای ثبت نمی‌شود', async () => {
    const invoiceRepository = new InMemoryInvoiceRepository();
    const paymentRepository = new InMemoryPaymentRepository();
    const subscriptionRepository = new InMemorySubscriptionRepository();
    const planRepository = new InMemoryPlanRepository();
    const clock = { now: () => new Date('2025-03-01T10:00:00Z') };
    let n = 0;
    const idGenerator = { generate: () => `id_${++n}` };
    await createPlanUseCase(
      { planRepository, idGenerator, clock },
      { code: 'pro', name: 'Pro', priceRial: 100000, billingCycle: 'monthly', trialDays: 0 },
    );
    const plan = await planRepository.findByCode('pro');
    if (plan === null) throw new Error('plan not created');
    const subscription = await createSubscriptionUseCase(
      { planRepository, subscriptionRepository, idGenerator, clock },
      { organizationId: 'org_1', planId: plan.id },
    );
    const invoice = await issueInvoiceUseCase(
      { invoiceRepository, subscriptionRepository, idGenerator, clock },
      { organizationId: 'org_1', subscriptionId: subscription.id, amountRial: 100000, dueAt: null },
    );
    const failingGateway = new HttpPaymentGateway({
      provider: 'zarinpal',
      baseUrl: baseUrl + '/fail500',
    });
    await expect(
      initiatePaymentUseCase(
        { invoiceRepository, paymentRepository, paymentGateway: failingGateway, idGenerator, clock },
        { invoiceId: invoice.id },
      ),
    ).rejects.toMatchObject({ code: 'PAYMENT_GATEWAY_UNAVAILABLE', statusCode: 502 });
    expect(await paymentRepository.findByInvoice(invoice.id)).toHaveLength(0);
  });
});
