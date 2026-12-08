/**
 * Compliance context — تست‌های HTTP routeها با Fastify inject و repositoryهای
 * in-memory.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerComplianceRoutes } from './presentation/compliance.routes.js';
import {
  InMemoryRulebookRepository,
  InMemoryInvoiceRepository,
  FixedClock,
  SequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';
import {
  InMemorySmsAdapter,
  InMemoryPaymentAdapter,
  InMemoryTaxAdapter,
  InMemoryRateAdapter,
} from './infrastructure/adapters.js';
import { ACTOR, HEADERS, inventory, transactions } from './compliance.routes.fixtures.js';

let app: FastifyInstance;
let smsAdapter: InMemorySmsAdapter;
let paymentAdapter: InMemoryPaymentAdapter;
let taxAdapter: InMemoryTaxAdapter;
let rateAdapter: InMemoryRateAdapter;

beforeAll(async () => {
  smsAdapter = new InMemorySmsAdapter();
  paymentAdapter = new InMemoryPaymentAdapter();
  taxAdapter = new InMemoryTaxAdapter();
  rateAdapter = new InMemoryRateAdapter();

  app = Fastify();
  registerErrorHandler(app);
  registerComplianceRoutes(app, {
    rulebookRepository: new InMemoryRulebookRepository(),
    invoiceRepository: new InMemoryInvoiceRepository(),
    transactionRepository: transactions,
    inventoryRepository: inventory,
    smsPort: smsAdapter,
    paymentPort: paymentAdapter,
    taxPort: taxAdapter,
    ratePort: rateAdapter,
    clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
    idGenerator: new SequentialIdGenerator('compliance-test'),
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('compliance HTTP routes — rulebook versioning', () => {
  it('requires an organization header', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions',
      payload: { code: 'VAT', content: '{}' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('TENANT_REQUIRED');
  });

  it('creates a new immutable version and activates it with an effective date', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions',
      headers: HEADERS,
      payload: { code: 'VAT', content: '{"rate":0.09}' },
    });
    expect(created.statusCode).toBe(201);
    const version = created.json().version;
    expect(version.status).toBe('draft');
    expect(version.version).toBe(1);
    expect(version.effective_from).toBeNull();

    const activated = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/rulebooks/versions/${version.id}/activate`,
      headers: HEADERS,
      payload: { effective_from: '2026-01-01T00:00:00.000Z' },
    });
    expect(activated.statusCode).toBe(200);
    expect(activated.json().version.status).toBe('active');
    expect(activated.json().version.effective_from).toBe('2026-01-01T00:00:00.000Z');

    // نسخه قدیمی بدون تغییر خوانده می‌شود (immutable).
    const fetched = await app.inject({
      method: 'GET',
      url: `/api/v1/compliance/rulebooks/versions/${version.id}`,
      headers: HEADERS,
    });
    expect(fetched.statusCode).toBe(200);
    expect(fetched.json().version.content).toBe('{"rate":0.09}');
    expect(fetched.json().version.version).toBe(1);
  });

  it('rejects re-activation of an already active version', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions',
      headers: HEADERS,
      payload: { code: 'VAT', content: 'v2' },
    });
    const version = created.json().version;
    expect(version.version).toBe(2);

    const first = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/rulebooks/versions/${version.id}/activate`,
      headers: HEADERS,
      payload: { effective_from: '2026-02-01T00:00:00.000Z' },
    });
    expect(first.statusCode).toBe(200);

    const second = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/rulebooks/versions/${version.id}/activate`,
      headers: HEADERS,
      payload: { effective_from: '2026-03-01T00:00:00.000Z' },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('RULEBOOK_VERSION_IMMUTABLE');
  });

  it('resolves the active version at a given instant', async () => {
    // قبل از تاریخ اثر نسخه 1: هیچ نسخه فعال نیست.
    const before = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/active?code=VAT&at=2025-12-01T00:00:00.000Z',
      headers: HEADERS,
    });
    expect(before.statusCode).toBe(200);
    expect(before.json().version).toBeNull();

    // در بازه اثر نسخه 1: نسخه 1.
    const atV1 = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/active?code=VAT&at=2026-01-15T00:00:00.000Z',
      headers: HEADERS,
    });
    expect(atV1.statusCode).toBe(200);
    expect(atV1.json().version.version).toBe(1);

    // بعد از اثر نسخه 2: نسخه 2.
    const atV2 = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/active?code=VAT&at=2026-02-15T00:00:00.000Z',
      headers: HEADERS,
    });
    expect(atV2.statusCode).toBe(200);
    expect(atV2.json().version.version).toBe(2);
  });

  it('rejects an invalid effective date', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions',
      headers: HEADERS,
      payload: { code: 'OTHER', content: 'x' },
    });
    const version = created.json().version;
    const response = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/rulebooks/versions/${version.id}/activate`,
      headers: HEADERS,
      payload: { effective_from: 'not-a-date' },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json().error.code).toBe('INVALID_EFFECTIVE_DATE');
  });
});

describe('compliance HTTP routes — invoices', () => {
  async function createSampleInvoice(): Promise<string> {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/invoices',
      headers: HEADERS,
      payload: {
        items: [
          {
            sku_id: 'sku-1',
            weight_g: '10.5',
            fineness: 750,
            rate_snapshot: '3500000',
            wage_amount: '500000.00',
            tax_amount: '0.00',
            line_total: '37250000.00',
          },
        ],
      },
    });
    expect(response.statusCode).toBe(201);
    return response.json().invoice.id;
  }

  it('creates an invoice with exact decimal components', async () => {
    const invoiceId = await createSampleInvoice();
    const fetched = await app.inject({
      method: 'GET',
      url: `/api/v1/compliance/invoices/${invoiceId}`,
      headers: HEADERS,
    });
    const invoice = fetched.json().invoice;
    expect(invoice.status).toBe('draft');
    expect(invoice.total_amount).toBe('37250000.00');
    expect(invoice.items[0].rate_snapshot).toBe('3500000');
    expect(invoice.invoice_number).toBeNull();
  });

  it('issues an invoice with an idempotent number', async () => {
    const invoiceId = await createSampleInvoice();
    const first = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/invoices/${invoiceId}/issue`,
      headers: HEADERS,
      payload: { invoice_number: 'INV-1400-0001' },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().invoice.status).toBe('issued');
    expect(first.json().invoice.invoice_number).toBe('INV-1400-0001');

    // انتشار مجدد با همان شماره: همان نتیجه (idempotent).
    const repeat = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/invoices/${invoiceId}/issue`,
      headers: HEADERS,
      payload: { invoice_number: 'INV-1400-0001' },
    });
    expect(repeat.statusCode).toBe(200);
    expect(repeat.json().invoice.invoice_number).toBe('INV-1400-0001');

    // انتشار مجدد با شماره دیگر: خطا.
    const conflict = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/invoices/${invoiceId}/issue`,
      headers: HEADERS,
      payload: { invoice_number: 'INV-1400-0002' },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error.code).toBe('INVOICE_ALREADY_ISSUED');
  });

  it('rejects a duplicate invoice number across invoices', async () => {
    const firstId = await createSampleInvoice();
    const secondId = await createSampleInvoice();

    const first = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/invoices/${firstId}/issue`,
      headers: HEADERS,
      payload: { invoice_number: 'INV-1400-0003' },
    });
    expect(first.statusCode).toBe(200);

    const second = await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/invoices/${secondId}/issue`,
      headers: HEADERS,
      payload: { invoice_number: 'INV-1400-0003' },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('DUPLICATE_INVOICE_NUMBER');
  });

  it('rejects an invalid decimal amount', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/invoices',
      headers: HEADERS,
      payload: {
        items: [
          {
            sku_id: 'sku-1',
            weight_g: '10.12345',
            fineness: 750,
            rate_snapshot: '3500000',
            wage_amount: '0.00',
            tax_amount: '0.00',
            line_total: '0.00',
          },
        ],
      },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('compliance HTTP routes — adapters', () => {
  it('sends an SMS successfully through the stub', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/sms',
      headers: HEADERS,
      payload: { to: '09121234567', text: 'صورتحساب صادر شد.' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().accepted).toBe(true);
    expect(response.json().provider_message_id).toBe('sms-1');
  });

  it('fails an SMS send for an invalid recipient', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/sms',
      headers: HEADERS,
      payload: { to: '123', text: 'سلام' },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json().error.code).toBe('SMS_SEND_FAILED');
  });

  it('charges a payment successfully through the stub', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/payment',
      headers: HEADERS,
      payload: {
        amount: '1500000.00',
        currency: 'IRR',
        reference: 'INV-1400-0001',
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().accepted).toBe(true);
    expect(response.json().transaction_id).toBe('pay-1');
  });

  it('fails a payment above the stub limit', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/payment',
      headers: HEADERS,
      payload: {
        amount: '9999999999.00',
        currency: 'IRR',
        reference: 'INV-1400-0001',
      },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json().error.code).toBe('PAYMENT_FAILED');
  });

  it('quotes tax through the stub', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/tax',
      headers: HEADERS,
      payload: { taxable_amount: '1000.00' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().rate).toBe('0.09');
    expect(response.json().tax_amount).toBe('90.00');
  });

  it('quotes a rate through the stub', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/rate',
      headers: HEADERS,
      payload: { currency: 'IRR' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().rate).toBe('3500000');
    expect(response.json().currency).toBe('IRR');
  });
});

describe('compliance HTTP routes — reports', () => {
  it('filters the sales report by period', async () => {
    const january = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/reports/sales?from=2026-01-01T00:00:00.000Z&to=2026-01-31T23:59:59.000Z',
      headers: HEADERS,
    });
    expect(january.statusCode).toBe(200);
    const januaryReport = january.json().report;
    expect(januaryReport.sale_count).toBe(2);
    expect(januaryReport.return_count).toBe(1);
    expect(januaryReport.total_sales).toBe('1250.50');
    expect(januaryReport.total_returns).toBe('100.00');
    expect(januaryReport.net_sales).toBe('1150.50');

    const february = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/reports/sales?from=2026-02-01T00:00:00.000Z&to=2026-02-28T23:59:59.000Z',
      headers: HEADERS,
    });
    expect(february.json().report.sale_count).toBe(1);
    expect(february.json().report.total_sales).toBe('500.00');
  });

  it('returns an empty sales report for another organization', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/reports/sales?from=2026-01-01T00:00:00.000Z&to=2026-12-31T23:59:59.000Z',
      headers: { 'x-organization-id': 'org-other', 'x-user-id': ACTOR },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().report.sale_count).toBe(0);
    expect(response.json().report.total_sales).toBe('0.00');
  });

  it('builds the inventory report with snapshot valuation', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/reports/inventory',
      headers: HEADERS,
    });
    expect(response.statusCode).toBe(200);
    const report = response.json().report;
    expect(report.sku_count).toBe(2);
    expect(report.total_weight_g).toBe('12.7500');
    expect(report.total_value).toBe('44625000.00');
  });

  it('builds the tax report from issued invoices only', async () => {
    // سازمان جداگانه تا صورتحساب‌های تست‌های قبلی در این گزارش شمرده نشوند.
    const taxHeaders = { 'x-organization-id': 'org-tax-report', 'x-user-id': ACTOR };
    // یک صورتحساب بساز و منتشر کن.
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/invoices',
      headers: taxHeaders,
      payload: {
        items: [
          {
            sku_id: 'sku-9',
            weight_g: '1',
            fineness: 750,
            rate_snapshot: '3500000',
            wage_amount: '0.00',
            tax_amount: '90.00',
            line_total: '90.00',
          },
        ],
      },
    });
    const invoiceId = created.json().invoice.id;
    await app.inject({
      method: 'POST',
      url: `/api/v1/compliance/invoices/${invoiceId}/issue`,
      headers: taxHeaders,
      payload: { invoice_number: 'INV-1400-9001' },
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/reports/tax?from=2026-01-01T00:00:00.000Z&to=2026-01-02T00:00:00.000Z',
      headers: taxHeaders,
    });
    expect(response.statusCode).toBe(200);
    const report = response.json().report;
    expect(report.invoice_count).toBe(1);
    expect(report.total_tax).toBe('90.00');
    expect(report.total_invoiced).toBe('90.00');
  });

  it('rejects a report without a period', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/reports/sales',
      headers: HEADERS,
    });
    expect(response.statusCode).toBe(400);
  });
});


describe('compliance HTTP routes - unknown resources return 404', () => {
  it('returns 404 for an unknown rulebook version id', async () => {
    const fetched = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/rulebooks/versions/no-such-version',
      headers: HEADERS,
    });
    expect(fetched.statusCode).toBe(404);
    expect(fetched.json().error.code).toBe('RULEBOOK_VERSION_NOT_FOUND');

    const activated = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/rulebooks/versions/no-such-version/activate',
      headers: HEADERS,
      payload: { effective_from: '2026-06-01T00:00:00.000Z' },
    });
    expect(activated.statusCode).toBe(404);
    expect(activated.json().error.code).toBe('RULEBOOK_VERSION_NOT_FOUND');
  });

  it('returns 404 for an unknown invoice id', async () => {
    const fetched = await app.inject({
      method: 'GET',
      url: '/api/v1/compliance/invoices/no-such-invoice',
      headers: HEADERS,
    });
    expect(fetched.statusCode).toBe(404);
    expect(fetched.json().error.code).toBe('INVOICE_NOT_FOUND');

    const issued = await app.inject({
      method: 'POST',
      url: '/api/v1/compliance/invoices/no-such-invoice/issue',
      headers: HEADERS,
      payload: { invoice_number: 'INV-1400-4040' },
    });
    expect(issued.statusCode).toBe(404);
    expect(issued.json().error.code).toBe('INVOICE_NOT_FOUND');
  });
});

describe('compliance HTTP routes - tax and rate adapter failure paths', () => {
  let failingApp: FastifyInstance;

  beforeAll(async () => {
    failingApp = Fastify();
    registerErrorHandler(failingApp);
    registerComplianceRoutes(failingApp, {
      rulebookRepository: new InMemoryRulebookRepository(),
      invoiceRepository: new InMemoryInvoiceRepository(),
      transactionRepository: transactions,
      inventoryRepository: inventory,
      smsPort: new InMemorySmsAdapter(),
      paymentPort: new InMemoryPaymentAdapter(),
      taxPort: new InMemoryTaxAdapter({ failAll: true }),
      ratePort: new InMemoryRateAdapter({ failAll: true }),
      clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
      idGenerator: new SequentialIdGenerator('compliance-test-failing'),
    });
    await failingApp.ready();
  });

  afterAll(async () => {
    await failingApp.close();
  });

  it('returns 502 when the tax provider fails', async () => {
    const response = await failingApp.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/tax',
      headers: HEADERS,
      payload: { taxable_amount: '1000.00' },
    });
    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe('TAX_QUOTE_FAILED');
  });

  it('returns 502 when the rate provider fails', async () => {
    const response = await failingApp.inject({
      method: 'POST',
      url: '/api/v1/compliance/adapters/rate',
      headers: HEADERS,
      payload: { currency: 'IRR' },
    });
    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe('RATE_QUOTE_FAILED');
  });
});
