/**
 * Compliance context P13.21 — adapterهای HTTP واقعی، factory محیطی،
 * و فهرست نسخه‌های rulebook با تاریخ اثر.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerComplianceRoutes } from './presentation/compliance.routes.js';
import {
  HttpPaymentAdapter,
  HttpRateAdapter,
  HttpSmsAdapter,
  HttpTaxAdapter,
} from './infrastructure/http-adapters.js';
import { resolveComplianceAdapters } from './infrastructure/adapter-factory.js';
import {
  InMemoryInvoiceRepository,
  InMemoryRulebookRepository,
} from './infrastructure/in-memory.repositories.js';
import { InMemoryPosTransactionRepository } from '../keifi/infrastructure/in-memory.repositories.js';
import { keifiTransactionsForReport } from './infrastructure/keifi-pos-report.adapter.js';
import { InMemoryReportInventoryRepository } from './infrastructure/in-memory.repositories.js';
import { FixedClock, SequentialIdGenerator } from './infrastructure/in-memory.repositories.js';

const ORG = 'org-p1321';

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

interface RecordedAdapterRequest {
  url: string;
  authorization: string | undefined;
  body: Record<string, unknown>;
}

describe('compliance P13.21 — HTTP adapters', () => {
  let server: Server;
  let baseUrl = '';
  const recorded: RecordedAdapterRequest[] = [];

  beforeAll(async () => {
    server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = req.url ?? '/';
      if (req.method === 'POST' && url.startsWith('/slow/')) {
        // عمداً پاسخ نمی‌دهیم تا timeout سمت adapter واقعاً فعال شود.
        return;
      }
      if (req.method === 'GET' && url.startsWith('/slow/')) {
        return;
      }
      if (req.method === 'POST' && url.startsWith('/badshape/')) {
        await readBody(req);
        sendJson(res, 200, { rate: 12 });
        return;
      }
      if (req.method === 'POST' && url.startsWith('/badpayload/')) {
        await readBody(req);
        sendJson(res, 200, ['not', 'an', 'object']);
        return;
      }
      if (req.method === 'GET' && url === '/health') {
        sendJson(res, 200, { ok: true });
        return;
      }
      if (req.method === 'POST' && url.endsWith('/send')) {
        const body = await readBody(req);
        recorded.push({
          url,
          authorization: req.headers['authorization'] as string | undefined,
          body,
        });
        sendJson(res, 200, { accepted: true, providerMessageId: 'sms-1' });
        return;
      }
      if (req.method === 'POST' && url.endsWith('/charge')) {
        const body = await readBody(req);
        recorded.push({
          url,
          authorization: req.headers['authorization'] as string | undefined,
          body,
        });
        sendJson(res, 200, { accepted: true, transactionId: 'pay-1' });
        return;
      }
      if (req.method === 'POST' && url.endsWith('/quote')) {
        const body = await readBody(req);
        recorded.push({
          url,
          authorization: req.headers['authorization'] as string | undefined,
          body,
        });
        if (typeof body['currency'] === 'string') {
          if (body['currency'] === 'BAD') {
            sendJson(res, 200, { rate: 'abc' });
            return;
          }
          sendJson(res, 200, { rate: '3500000', currency: body['currency'] });
          return;
        }
        sendJson(res, 200, { taxAmount: '90.00', rate: '0.09' });
        return;
      }
      sendJson(res, 404, { error: 'not found' });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    baseUrl = 'http://127.0.0.1:' + String(port);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('sms واقعی ارسال و probe می‌کند؛ گیرنده نامعتبر محلی رد می‌شود', async () => {
    const sms = new HttpSmsAdapter({ provider: 'smsir', baseUrl });
    const result = await sms.send({ to: '09121234567', text: 'سلام' });
    expect(result).toEqual({ accepted: true, providerMessageId: 'sms-1' });
    const probe = await sms.probe();
    expect(probe.ok).toBe(true);
    await expect(sms.send({ to: '123', text: 'x' })).rejects.toMatchObject({
      code: 'INVALID_SMS_RECIPIENT',
    });
  });

  it('payment واقعی شارژ می‌کند؛ مبلغ نامعتبر محلی رد می‌شود', async () => {
    const payment = new HttpPaymentAdapter({ provider: 'zarinpal', baseUrl });
    const result = await payment.charge({ amount: '100.00', currency: 'IRT', reference: 'r-1' });
    expect(result).toEqual({ accepted: true, transactionId: 'pay-1' });
    await expect(
      payment.charge({ amount: 'abc', currency: 'IRT', reference: 'r-1' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_AMOUNT_OUT_OF_BOUNDS' });
  });

  it('tax واقعی quote می‌دهد', async () => {
    const tax = new HttpTaxAdapter({ provider: 'tax', baseUrl });
    const result = await tax.quote({ organizationId: ORG, taxableAmount: '1000.00' });
    expect(result).toEqual({ taxAmount: '90.00', rate: '0.09' });
  });

  it('rate واقعی quote می‌دهد؛ نرخ نامعتبر خطا می‌دهد', async () => {
    const rate = new HttpRateAdapter({ provider: 'rate', baseUrl });
    const result = await rate.quote({ currency: 'XAU' });
    expect(result.rate).toBe('3500000');
    expect(result.currency).toBe('XAU');
    await expect(rate.quote({ currency: 'BAD' })).rejects.toMatchObject({
      code: 'INVALID_RATE_VALUE',
    });
  });

  it('timeout واقعی به ADAPTER_INVOCATION_FAILED (۵۰۲) نگاشت می‌شود', async () => {
    const slow = new HttpTaxAdapter({ provider: 'slow', baseUrl: baseUrl + '/slow', timeoutMs: 50 });
    await expect(
      slow.quote({ organizationId: ORG, taxableAmount: '1.00' }),
    ).rejects.toMatchObject({ code: 'ADAPTER_INVOCATION_FAILED', statusCode: 502 });
    await expect(
      slow.quote({ organizationId: ORG, taxableAmount: '1.00' }),
    ).rejects.toThrowError(/timeout/);
  });

  it('قرارداد سیم adapterها: مسیر، متد POST، Bearer و بدنهٔ JSON دقیق', async () => {
    recorded.length = 0;
    const sms = new HttpSmsAdapter({ provider: 'smsir', baseUrl, apiKey: 'key-s' });
    const payment = new HttpPaymentAdapter({ provider: 'zarinpal', baseUrl, apiKey: 'key-p' });
    const rate = new HttpRateAdapter({ provider: 'gold', baseUrl });
    const tax = new HttpTaxAdapter({ provider: 'tax', baseUrl, apiKey: 'key-t' });
    await sms.send({ to: '09121234567', text: 'سلام' });
    await payment.charge({ amount: '100.00', currency: 'IRT', reference: 'r-9' });
    await rate.quote({ currency: 'XAU' });
    await tax.quote({ organizationId: ORG, taxableAmount: '1000.00' });
    expect(recorded).toEqual([
      {
        url: '/send',
        authorization: 'Bearer key-s',
        body: { to: '09121234567', text: 'سلام' },
      },
      {
        url: '/charge',
        authorization: 'Bearer key-p',
        body: { amount: '100.00', currency: 'IRT', reference: 'r-9' },
      },
      { url: '/quote', authorization: undefined, body: { currency: 'XAU' } },
      {
        url: '/quote',
        authorization: 'Bearer key-t',
        body: { organizationId: ORG, taxableAmount: '1000.00' },
      },
    ]);
  });

  it('پاسخ نامعتبر ارائه‌دهنده: نرخ غیرعددی INVALID_RATE_VALUE و شکل غیرشیء AdapterInvocationError', async () => {
    const badRate = new HttpRateAdapter({ provider: 'gold', baseUrl: baseUrl + '/badshape' });
    await expect(badRate.quote({ currency: 'XAU' })).rejects.toMatchObject({
      code: 'INVALID_RATE_VALUE',
    });
    const nonObject = new HttpRateAdapter({ provider: 'gold', baseUrl: baseUrl + '/badpayload' });
    await expect(nonObject.quote({ currency: 'XAU' })).rejects.toMatchObject({
      code: 'ADAPTER_INVOCATION_FAILED',
      statusCode: 502,
    });
  });

  it('factory: پیش‌فرض fake، واقعی بدون baseUrl خطا، ناشناخته خطا', () => {
    const fake = resolveComplianceAdapters({});
    expect(fake.smsPort.constructor.name).toBe('InMemorySmsAdapter');
    expect(fake.paymentPort.constructor.name).toBe('InMemoryPaymentAdapter');
    expect(fake.taxPort.constructor.name).toBe('InMemoryTaxAdapter');
    expect(fake.ratePort.constructor.name).toBe('InMemoryRateAdapter');
    try {
      resolveComplianceAdapters({ smsProvider: 'smsir' });
      expect.unreachable();
    } catch (error) {
      expect((error as { code?: string }).code).toBe('ADAPTER_CONFIG_INVALID');
    }
    expect(() => resolveComplianceAdapters({ rateFeed: 'weird' })).toThrowError(
      'ارائه‌دهنده ناشناخته',
    );
    const real = resolveComplianceAdapters({
      smsProvider: 'kavenegar',
      smsBaseUrl: 'https://sms.example.com',
      taxAdapter: 'real',
      taxBaseUrl: 'https://tax.example.com',
      rateFeed: 'real',
      rateBaseUrl: 'https://rate.example.com',
    });
    expect(real.smsPort.constructor.name).toBe('HttpSmsAdapter');
    expect(real.taxPort.constructor.name).toBe('HttpTaxAdapter');
    expect(real.ratePort.constructor.name).toBe('HttpRateAdapter');
  });
});

describe('compliance P13.21 — فهرست نسخه‌ها و تاریخ اثر از route', () => {
  let app: FastifyInstance;
  const HEADERS = { 'x-organization-id': ORG, 'x-user-id': 'user-1' };

  beforeAll(async () => {
    const rulebookRepository = new InMemoryRulebookRepository();
    const invoiceRepository = new InMemoryInvoiceRepository();
    const transactionRepository = keifiTransactionsForReport(
      new InMemoryPosTransactionRepository(),
    );
    const inventoryRepository = new InMemoryReportInventoryRepository();
    const adapters = resolveComplianceAdapters({});
    const clock = new FixedClock(new Date('2026-03-01T00:00:00.000Z'));
    const idGenerator = new SequentialIdGenerator('rb');
    app = Fastify();
    registerErrorHandler(app);
    registerComplianceRoutes(app, {
      rulebookRepository,
      invoiceRepository,
      transactionRepository,
      inventoryRepository,
      smsPort: adapters.smsPort,
      paymentPort: adapters.paymentPort,
      taxPort: adapters.taxPort,
      ratePort: adapters.ratePort,
      clock,
      idGenerator,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('ایجاد دو نسخه، فعال‌سازی با تاریخ اثر، فهرست و active در لحظه', async () => {
    const v1 = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions',
      headers: HEADERS,
      payload: { code: 'VAT', content: '{"rate":"0.09"}' },
    });
    expect(v1.statusCode).toBe(201);
    const id1 = v1.json().version.id as string;
    const v2 = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions',
      headers: HEADERS,
      payload: { code: 'VAT', content: '{"rate":"0.10"}' },
    });
    const id2 = v2.json().version.id as string;
    const act = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions/' + id1 + '/activate',
      headers: HEADERS,
      payload: { effective_from: '2026-03-10T00:00:00.000Z' },
    });
    expect(act.statusCode).toBe(200);
    expect(act.json().version.effective_from).toBe('2026-03-10T00:00:00.000Z');
    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/versions?code=VAT',
      headers: HEADERS,
    });
    expect(list.json().versions).toHaveLength(2);
    const activeOnly = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/versions?code=VAT&status=active',
      headers: HEADERS,
    });
    expect(activeOnly.json().versions).toHaveLength(1);
    const before = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/active?code=VAT&at=2026-03-01T00:00:00.000Z',
      headers: HEADERS,
    });
    expect(before.json().version).toBeNull();
    const after = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/active?code=VAT&at=2026-03-20T00:00:00.000Z',
      headers: HEADERS,
    });
    expect(after.json().version.id).toBe(id1);
    expect(id2.length).toBeGreaterThan(0);
  });
});