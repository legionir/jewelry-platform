/**
 * Compliance context — routeهای Fastify.
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 *
 * احراز هویت: سازمان از هدر `x-organization-id` و کاربر از هدر `x-user-id`
 * خوانده می‌شود (در فاز P3.10 با auth guard واقعی جایگزین می‌شود).
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import {
  createRulebookVersionUseCase,
  activateRulebookVersionUseCase,
  getActiveRulebookVersionUseCase,
  getRulebookVersionUseCase,
  listRulebookVersionsUseCase,
} from '../application/rulebook.js';
import {
  createInvoiceUseCase,
  issueInvoiceUseCase,
  getInvoiceUseCase,
} from '../application/invoice.js';
import {
  salesReportUseCase,
  taxReportUseCase,
  inventoryReportUseCase,
  type ReportDeps,
  type ReportTransactionRepository,
  type ReportInventoryRepository,
} from '../application/reports.js';
import { TenantRequiredError } from '../domain/errors.js';
import type {
  RulebookRepository,
  InvoiceRepository,
  SmsPort,
  PaymentPort,
  TaxPort,
  RatePort,
  Clock,
  IdGenerator,
} from '../application/ports.js';

// ---- schemaها --------------------------------------------------------------

/** schema بدنه POST /rulebooks/versions. */
const rulebookCreateBodySchema = z.object({
  code: z.string().min(1).max(64),
  content: z.string().min(1).max(100_000),
});

/** schema بدنه POST /rulebooks/versions/:id/activate. */
const rulebookActivateBodySchema = z.object({
  effective_from: z.string().min(10).max(40),
});

/** schema query GET /rulebooks/versions. */
const rulebookListQuerySchema = z.object({
  code: z.string().min(1).max(64).optional(),
  status: z.enum(['draft', 'active', 'superseded']).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

/** schema query GET /rulebooks/active. */
const rulebookActiveQuerySchema = z.object({
  code: z.string().min(1).max(64),
  at: z.string().min(10).max(40).optional(),
});

/** schema قلم صورتحساب. */
const invoiceItemSchema = z.object({
  sku_id: z.string().min(1).max(128),
  weight_g: z.string().regex(/^\d+(\.\d{1,4})?$/),
  fineness: z.number().int().min(1).max(1000),
  rate_snapshot: z.string().regex(/^\d+(\.\d{1,4})?$/),
  wage_amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  tax_amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  line_total: z.string().regex(/^\d+(\.\d{1,2})?$/),
});

/** schema بدنه POST /invoices. */
const invoiceCreateBodySchema = z.object({
  items: z.array(invoiceItemSchema).min(1).max(100),
});

/** schema بدنه POST /invoices/:id/issue. */
const invoiceIssueBodySchema = z.object({
  invoice_number: z.string().min(1).max(64),
});

/** schema query گزارش‌ها. */
const reportQuerySchema = z.object({
  from: z.string().min(10).max(40),
  to: z.string().min(10).max(40),
});

/** schema بدنه POST /adapters/sms. */
const smsBodySchema = z.object({
  // اعتبارسنجی گیرنده بر عهده adapter است (خطا → 422 SMS_SEND_FAILED).
  to: z.string().min(1).max(20),
  text: z.string().min(1).max(500),
});

/** schema بدنه POST /adapters/payment. */
const paymentBodySchema = z.object({
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  currency: z.string().min(2).max(8),
  reference: z.string().min(1).max(128),
});

/** schema بدنه POST /adapters/tax. */
const taxBodySchema = z.object({
  taxable_amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
});

/** schema بدنه POST /adapters/rate. */
const rateBodySchema = z.object({
  currency: z.string().min(2).max(8),
});

/** وابستگی‌های routeهای compliance. */
export interface ComplianceRoutesDeps {
  rulebookRepository: RulebookRepository;
  invoiceRepository: InvoiceRepository;
  transactionRepository: ReportTransactionRepository;
  inventoryRepository: ReportInventoryRepository;
  smsPort: SmsPort;
  paymentPort: PaymentPort;
  taxPort: TaxPort;
  ratePort: RatePort;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** خواندن شناسه سازمان از هدر tenant. */
function requireOrganizationId(request: {
  headers: Record<string, unknown>;
}): string {
  const raw = request.headers['x-organization-id'];
  const value = typeof raw === 'string' ? raw : undefined;
  if (!value) {
    throw new TenantRequiredError();
  }
  return value;
}

/** خواندن شناسه کاربر جاری: اولویت با کاربر احرازشده از توکن، سپس هدر (تست). */
function requireUserId(request: {
  user?: { id: string } | null;
  headers: Record<string, unknown>;
}): string {
  const value =
    request.user !== undefined
      ? (request.user?.id ?? '')
      : typeof request.headers['x-user-id'] === 'string'
        ? (request.headers['x-user-id'] as string)
        : undefined;
  if (!value) {
    const error = new Error('هدر x-user-id الزامی است.') as Error & {
      statusCode: number;
    };
    error.statusCode = 401;
    (error as unknown as { code: string }).code = 'USER_REQUIRED';
    throw error;
  }
  return value;
}

/** ثبت routeهای compliance روی instance. */
export function registerComplianceRoutes(
  app: FastifyInstance,
  deps: ComplianceRoutesDeps,
): void {
  const rulebookDeps = {
    rulebookRepository: deps.rulebookRepository,
    clock: deps.clock,
    idGenerator: deps.idGenerator,
  };
  const invoiceDeps = {
    invoiceRepository: deps.invoiceRepository,
    clock: deps.clock,
    idGenerator: deps.idGenerator,
  };
  const reportDeps: ReportDeps = {
    transactionRepository: deps.transactionRepository,
    invoiceRepository: deps.invoiceRepository,
  };

  // ---- rulebook -----------------------------------------------------------

  app.post('/api/v1/compliance/rulebooks/versions', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const createdByUserId = requireUserId(request);
    const body = rulebookCreateBodySchema.parse(request.body);
    const { version } = await createRulebookVersionUseCase(rulebookDeps, {
      organizationId,
      code: body.code,
      content: body.content,
      createdByUserId,
    });
    return reply.status(201).send({ version: serializeRulebook(version) });
  });

  app.post('/api/v1/compliance/rulebooks/versions/:id/activate', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = rulebookActivateBodySchema.parse(request.body);
    const { id } = request.params as { id: string };
    const { version } = await activateRulebookVersionUseCase(rulebookDeps, {
      organizationId,
      versionId: id,
      effectiveFrom: body.effective_from,
    });
    return reply.status(200).send({ version: serializeRulebook(version) });
  });

  app.get('/api/v1/compliance/rulebooks/versions', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const query = rulebookListQuerySchema.parse(request.query);
    const { versions } = await listRulebookVersionsUseCase(rulebookDeps, {
      organizationId,
      ...(query.code !== undefined ? { code: query.code } : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
    });
    const page = sliceList(versions.map((version) => serializeRulebook(version)), query);
    return reply.status(200).send({
      versions: page.items,
      total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore,
    });
  });

  app.get('/api/v1/compliance/rulebooks/active', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const query = rulebookActiveQuerySchema.parse(request.query);
    const { version } = await getActiveRulebookVersionUseCase(rulebookDeps, {
      organizationId,
      code: query.code,
      ...(query.at !== undefined ? { at: query.at } : {}),
    });
    return reply.status(200).send({
      version: version ? serializeRulebook(version) : null,
    });
  });

  app.get('/api/v1/compliance/rulebooks/versions/:id', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const { id } = request.params as { id: string };
    const { version } = await getRulebookVersionUseCase(rulebookDeps, {
      organizationId,
      versionId: id,
    });
    return reply.status(200).send({ version: serializeRulebook(version) });
  });

  // ---- invoices -----------------------------------------------------------

  app.post('/api/v1/compliance/invoices', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const createdByUserId = requireUserId(request);
    const body = invoiceCreateBodySchema.parse(request.body);
    const { invoice } = await createInvoiceUseCase(invoiceDeps, {
      organizationId,
      items: body.items.map((item) => ({
        skuId: item.sku_id,
        weightG: item.weight_g,
        fineness: item.fineness,
        rateSnapshot: item.rate_snapshot,
        wageAmount: item.wage_amount,
        taxAmount: item.tax_amount,
        lineTotal: item.line_total,
      })),
      createdByUserId,
    });
    return reply.status(201).send({ invoice: serializeInvoice(invoice) });
  });

  app.post('/api/v1/compliance/invoices/:id/issue', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const { id } = request.params as { id: string };
    const body = invoiceIssueBodySchema.parse(request.body);
    const { invoice } = await issueInvoiceUseCase(invoiceDeps, {
      organizationId,
      invoiceId: id,
      invoiceNumber: body.invoice_number,
    });
    return reply.status(200).send({ invoice: serializeInvoice(invoice) });
  });

  app.get('/api/v1/compliance/invoices/:id', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const { id } = request.params as { id: string };
    const { invoice } = await getInvoiceUseCase(invoiceDeps, {
      organizationId,
      invoiceId: id,
    });
    return reply.status(200).send({ invoice: serializeInvoice(invoice) });
  });

  // ---- reports ------------------------------------------------------------

  app.get('/api/v1/compliance/reports/sales', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const query = reportQuerySchema.parse(request.query);
    const report = await salesReportUseCase(reportDeps, {
      organizationId,
      period: { from: new Date(query.from), to: new Date(query.to) },
    });
    return reply.status(200).send({ report: serializeReport(report as unknown as Record<string, unknown>) });
  });

  app.get('/api/v1/compliance/reports/tax', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const query = reportQuerySchema.parse(request.query);
    const report = await taxReportUseCase(reportDeps, {
      organizationId,
      period: { from: new Date(query.from), to: new Date(query.to) },
    });
    return reply.status(200).send({ report: serializeReport(report as unknown as Record<string, unknown>) });
  });

  app.get('/api/v1/compliance/reports/inventory', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const report = await inventoryReportUseCase(
      { ...reportDeps, inventoryRepository: deps.inventoryRepository },
      { organizationId },
    );
    return reply.status(200).send({ report: serializeReport(report as unknown as Record<string, unknown>) });
  });

  // ---- adapters (تست‌پذیری فراخوانی موفق/شکست) -----------------------------

  app.post('/api/v1/compliance/adapters/sms', async (request, reply) => {
    const body = smsBodySchema.parse(request.body);
    try {
      const result = await deps.smsPort.send({ to: body.to, text: body.text });
      return reply.status(200).send({
        accepted: result.accepted,
        provider_message_id: result.providerMessageId,
      });
    } catch (error) {
      return reply.status(422).send({
        error: {
          code: 'SMS_SEND_FAILED',
          message: error instanceof Error ? error.message : 'ارسال پیامک شکست خورد.',
        },
      });
    }
  });

  app.post('/api/v1/compliance/adapters/payment', async (request, reply) => {
    const body = paymentBodySchema.parse(request.body);
    try {
      const result = await deps.paymentPort.charge({
        amount: body.amount,
        currency: body.currency,
        reference: body.reference,
      });
      return reply.status(200).send({
        accepted: result.accepted,
        transaction_id: result.transactionId,
      });
    } catch (error) {
      return reply.status(422).send({
        error: {
          code: 'PAYMENT_FAILED',
          message: error instanceof Error ? error.message : 'پرداخت شکست خورد.',
        },
      });
    }
  });

  app.post('/api/v1/compliance/adapters/tax', async (request, reply) => {
    const body = taxBodySchema.parse(request.body);
    try {
      const organizationId = requireOrganizationId(request);
      const result = await deps.taxPort.quote({
        organizationId,
        taxableAmount: body.taxable_amount,
      });
      return reply.status(200).send({
        tax_amount: result.taxAmount,
        rate: result.rate,
      });
    } catch (error) {
      return reply.status(502).send({
        error: {
          code: 'TAX_QUOTE_FAILED',
          message: error instanceof Error ? error.message : 'استعلام مالیات شکست خورد.',
        },
      });
    }
  });

  app.post('/api/v1/compliance/adapters/rate', async (request, reply) => {
    const body = rateBodySchema.parse(request.body);
    try {
      const result = await deps.ratePort.quote({ currency: body.currency });
      return reply.status(200).send({
        rate: result.rate,
        currency: result.currency,
        fetched_at: result.fetchedAt.toISOString(),
      });
    } catch (error) {
      return reply.status(502).send({
        error: {
          code: 'RATE_QUOTE_FAILED',
          message: error instanceof Error ? error.message : 'استعلام نرخ شکست خورد.',
        },
      });
    }
  });
}

// ---- serializerها -----------------------------------------------------------

/** سریال‌سازی نسخه rulebook برای پاسخ HTTP. */
function serializeRulebook(version: {
  id: string;
  organizationId: string;
  code: string;
  version: number;
  content: string;
  status: string;
  effectiveFrom: Date | null;
  createdByUserId: string;
  createdAt: Date;
}) {
  return {
    id: version.id,
    organization_id: version.organizationId,
    code: version.code,
    version: version.version,
    content: version.content,
    status: version.status,
    effective_from: version.effectiveFrom ? version.effectiveFrom.toISOString() : null,
    created_by_user_id: version.createdByUserId,
    created_at: version.createdAt.toISOString(),
  };
}

/** سریال‌سازی صورتحساب برای پاسخ HTTP. */
function serializeInvoice(invoice: {
  id: string;
  organizationId: string;
  invoiceNumber: string | null;
  status: string;
  items: readonly {
    skuId: string;
    weightG: string;
    fineness: number;
    rateSnapshot: string;
    wageAmount: string;
    taxAmount: string;
    lineTotal: string;
  }[];
  totalAmount: string;
  createdByUserId: string;
  createdAt: Date;
  issuedAt: Date | null;
}) {
  return {
    id: invoice.id,
    organization_id: invoice.organizationId,
    invoice_number: invoice.invoiceNumber,
    status: invoice.status,
    items: invoice.items.map((item) => ({
      sku_id: item.skuId,
      weight_g: item.weightG,
      fineness: item.fineness,
      rate_snapshot: item.rateSnapshot,
      wage_amount: item.wageAmount,
      tax_amount: item.taxAmount,
      line_total: item.lineTotal,
    })),
    total_amount: invoice.totalAmount,
    created_by_user_id: invoice.createdByUserId,
    created_at: invoice.createdAt.toISOString(),
    issued_at: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
  };
}

/** سریال‌سازی گزارش برای پاسخ HTTP (کلیدهای snake_case). */
function serializeReport(report: Record<string, unknown>) {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(report)) {
    const snakeKey = key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
    output[snakeKey] = value instanceof Date ? value.toISOString() : value;
  }
  return output;
}
