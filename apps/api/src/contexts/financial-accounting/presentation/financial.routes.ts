/**
 * Financial Accounting context — routeهای HTTP.
 *
 * همهٔ handlerها از use caseهای لایه application استفاده می‌کنند؛
 * هیچ منطق دامنه‌ای در این فایل تکرار نمی‌شود.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { createAccountUseCase } from '../application/create-account.js';
import { listAccounts } from '../application/list-accounts.js';
import { createJournalEntryUseCase } from '../application/create-journal-entry.js';
import { postJournalEntryUseCase } from '../application/post-journal-entry.js';
import { reverseJournalEntry } from '../application/reverse-journal-entry.js';
import { listJournalEntries } from '../application/list-journal-entries.js';
import { getJournalEntry } from '../application/create-journal-entry.js';
import { getPartyBalance } from '../application/get-party-balance.js';
import { listPartyLedger } from '../application/list-party-ledger.js';
import { createReceiptUseCase } from '../application/create-receipt.js';
import { createPaymentUseCase } from '../application/create-payment.js';
import { updateChequeStatusUseCase } from '../application/update-cheque-status.js';
import { FinancialError } from '../domain/errors.js';
import type {
  AccountRepository,
  FiscalPeriodRepository,
  JournalEntryRepository,
  PartyLedgerRepository,
  ReceiptRepository,
  PaymentRepository,
} from '../application/ports.js';

/** وابستگی‌های routeهای مالی. */
export interface FinancialRoutesDeps {
  accountRepository: AccountRepository;
  journalEntryRepository: JournalEntryRepository;
  partyLedgerRepository: PartyLedgerRepository;
  receiptRepository: ReceiptRepository;
  paymentRepository: PaymentRepository;
  /** دوره‌های حسابداری؛ اگر نباشد، ثبت دفتر بدون بررسی دوره انجام می‌شود. */
  fiscalPeriodRepository?: FiscalPeriodRepository;
}

/** شناسهٔ سازمان فعال از هدر (در فازهای بعد با auth واقعی جایگزین می‌شود). */
function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const header = request.headers['x-organization-id'];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new FinancialError('ORGANIZATION_ID_REQUIRED', 'هدر x-organization-id الزامی است.', 401);
  }
  return value.trim();
}

/** نگاشت خطاهای دامنه به پاسخ HTTP. */
function handleDomainError(
  error: unknown,
  reply: { code: (status: number) => unknown },
): { error: { code: string; message: string } } {
  if (error instanceof FinancialError) {
    reply.code(error.status);
    return { error: { code: error.code, message: error.message } };
  }
  throw error;
}

const accountSchema = z.object({
  code: z.string().regex(/^[1-9]\d{0,7}$/),
  name: z.string().min(2).max(200),
  type: z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']),
  parentAccountId: z.string().min(1).max(128).optional(),
  isActive: z.boolean().optional(),
});

const journalLineSchema = z.object({
  accountId: z.string().min(1).max(128),
  direction: z.enum(['debit', 'credit']),
  amountRial: z.string().regex(/^(?:0|[1-9]\d*)$/),
  description: z.string().max(500),
  partyId: z.string().min(1).max(128).optional(),
});

const journalEntrySchema = z.object({
  number: z.string().min(1).max(64),
  date: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'تاریخ نامعتبر است.'),
  description: z.string().max(500),
  lines: z.array(journalLineSchema).min(2).max(500),
});

const receiptSchema = z.object({
  partyId: z.string().min(1).max(128),
  amountRial: z.string().regex(/^(?:0|[1-9]\d*)$/),
  method: z.enum(['cash', 'bank', 'cheque']),
  chequeNumber: z.string().min(1).max(64).optional(),
  chequeDueDate: z.string().optional(),
  description: z.string().max(500),
  postedBy: z.string().min(1).max(128),
  number: z.string().min(1).max(64),
  date: z.string().optional(),
});

const paymentSchema = receiptSchema;

/** ثبت routeهای مالی. */
export function registerFinancialRoutes(app: FastifyInstance, deps: FinancialRoutesDeps): void {
  // POST /accounts — ایجاد حساب دفتری.
  app.post<{ Body: unknown }>('/accounts', async (request, reply) => {
    const parsed = accountSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const account = await createAccountUseCase(deps, {
        organizationId: currentOrganizationId(request),
        code: parsed.data.code,
        name: parsed.data.name,
        type: parsed.data.type,
        ...(parsed.data.parentAccountId !== undefined ? { parentAccountId: parsed.data.parentAccountId } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      });
      reply.code(201);
      return { data: account };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /accounts — فهرست حساب‌های فعال.
  app.get('/accounts', async (request, reply) => {
    try {
      const query = z
        .object({
          limit: z.coerce.number().int().min(1).max(500).optional(),
          offset: z.coerce.number().int().min(0).optional(),
        })
        .parse(request.query);
      const accounts = await listAccounts(deps, {
        organizationId: currentOrganizationId(request),
      });
      const page = sliceList(accounts, query);
      return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /journal-entries — ساخت دفتر draft.
  app.post<{ Body: unknown }>('/journal-entries', async (request, reply) => {
    const parsed = journalEntrySchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const entry = await createJournalEntryUseCase(deps, {
        organizationId: currentOrganizationId(request),
        number: parsed.data.number,
        date: new Date(parsed.data.date),
        description: parsed.data.description,
        lines: parsed.data.lines.map((line) => ({
          accountId: line.accountId,
          direction: line.direction,
          amountRial: line.amountRial,
          description: line.description,
          ...(line.partyId !== undefined ? { partyId: line.partyId } : {}),
        })),
      });
      reply.code(201);
      return { data: entry };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /journal-entries/:id/post — ثبت دفتر draft.
  app.post<{ Params: { id: string } }>('/journal-entries/:id/post', async (request, reply) => {
    const parsed = z.object({ postedBy: z.string().min(1).max(128) }).safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const entry = await postJournalEntryUseCase(deps, {
        organizationId: currentOrganizationId(request),
        journalEntryId: request.params.id,
        postedBy: parsed.data.postedBy,
      });
      return { data: entry };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /journal-entries/:id/reverse — معکوس‌کردن دفتر posted.
  app.post<{ Params: { id: string } }>('/journal-entries/:id/reverse', async (request, reply) => {
    const parsed = z.object({ postedBy: z.string().min(1).max(128) }).safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const reversal = await reverseJournalEntry(deps, {
        organizationId: currentOrganizationId(request),
        journalEntryId: request.params.id,
        postedBy: parsed.data.postedBy,
      });
      reply.code(201);
      return { data: reversal };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /journal-entries — فهرست دفترهای یک سازمان.
  app.get('/journal-entries', async (request, reply) => {
    try {
      const query = z
        .object({
          status: z.enum(['draft', 'posted', 'reversed']).optional(),
          limit: z.coerce.number().int().min(1).max(500).optional(),
          offset: z.coerce.number().int().min(0).optional(),
        })
        .parse(request.query);
      const entries = await listJournalEntries(deps, {
        organizationId: currentOrganizationId(request),
        ...(query.status === undefined ? {} : { status: query.status }),
      });
      const page = sliceList(entries, query);
      return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /journal-entries/:id — دریافت یک دفتر.
  app.get<{ Params: { id: string } }>('/journal-entries/:id', async (request, reply) => {
    try {
      const entry = await getJournalEntry(deps, {
        organizationId: currentOrganizationId(request),
        journalEntryId: request.params.id,
      });
      return { data: entry };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /parties/:id/balance — موجودی طرف‌حساب.
  app.get<{ Params: { id: string } }>('/parties/:id/balance', async (request, reply) => {
    try {
      const balance = await getPartyBalance(deps, {
        organizationId: currentOrganizationId(request),
        partyId: request.params.id,
      });
      return { data: { partyId: request.params.id, balanceRial: balance } };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /parties/:id/ledger — زیرمجموعهٔ طرف‌حساب.
  app.get<{ Params: { id: string } }>('/parties/:id/ledger', async (request, reply) => {
    try {
      const entries = await listPartyLedger(deps, {
        organizationId: currentOrganizationId(request),
        partyId: request.params.id,
      });
      return { data: entries };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /receipts — ایجاد رسید.
  app.post<{ Body: unknown }>('/receipts', async (request, reply) => {
    const parsed = receiptSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const result = await createReceiptUseCase(deps, {
        organizationId: currentOrganizationId(request),
        partyId: parsed.data.partyId,
        amountRial: parsed.data.amountRial,
        method: parsed.data.method,
        ...(parsed.data.chequeNumber !== undefined ? { chequeNumber: parsed.data.chequeNumber } : {}),
        ...(parsed.data.chequeDueDate !== undefined ? { chequeDueDate: parsed.data.chequeDueDate } : {}),
        description: parsed.data.description,
        postedBy: parsed.data.postedBy,
        number: parsed.data.number,
        ...(parsed.data.date !== undefined ? { date: new Date(parsed.data.date) } : {}),
      });
      reply.code(201);
      return { data: result };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /payments — ایجاد پرداخت.
  app.post<{ Body: unknown }>('/payments', async (request, reply) => {
    const parsed = paymentSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const result = await createPaymentUseCase(deps, {
        organizationId: currentOrganizationId(request),
        partyId: parsed.data.partyId,
        amountRial: parsed.data.amountRial,
        method: parsed.data.method,
        ...(parsed.data.chequeNumber !== undefined ? { chequeNumber: parsed.data.chequeNumber } : {}),
        ...(parsed.data.chequeDueDate !== undefined ? { chequeDueDate: parsed.data.chequeDueDate } : {}),
        description: parsed.data.description,
        postedBy: parsed.data.postedBy,
        number: parsed.data.number,
        ...(parsed.data.date !== undefined ? { date: new Date(parsed.data.date) } : {}),
      });
      reply.code(201);
      return { data: result };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /cheques/:id/status — تغییر وضعیت چک.
  app.post<{ Params: { id: string } }>('/cheques/:id/status', async (request, reply) => {
    const parsed = z.object({ status: z.enum(['cleared', 'bounced']) }).safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const result = await updateChequeStatusUseCase(deps, {
        organizationId: currentOrganizationId(request),
        chequeId: request.params.id,
        status: parsed.data.status,
      });
      return { data: result };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });
}
