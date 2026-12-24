/**
 * Financial Accounting context — routeهای عملیاتی تکمیلی.
 *
 * دوره‌های حسابداری (ایجاد/بستن/بازگشایی)، شمارش و تعدیل تطبیق،
 * گزارش‌های ترازنامه/طرف‌حساب/Aging، بازبینی دفتر و تسویه‌نامه‌های اتمیک.
 * همهٔ handlerها فقط به use caseها و پورت‌ها تکیه می‌کنند.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { createFiscalPeriod } from '../domain/fiscal-period.js';
import { FinancialError } from '../domain/errors.js';
import type {
  AccountRepository,
  AuditRepository,
  FiscalPeriodRepository,
  JournalEntryRepository,
  JournalReviewRepository,
  PartyLedgerRepository,
  ReconciliationRepository,
} from '../application/ports.js';
import { closeFiscalPeriodUseCase } from '../application/close-fiscal-period.js';
import { reopenFiscalPeriodUseCase } from '../application/reopen-fiscal-period.js';
import { createReconciliationAdjustmentUseCase } from '../application/create-reconciliation-adjustment.js';
import { recordReconciliationCountUseCase } from '../application/record-reconciliation-count.js';
import { getAgingReport, getPartyLedgerReport, getTrialBalance } from '../application/reports.js';
import { reviewJournalEntry } from '../application/review-journal-entry.js';
import { postSettlementUseCase } from '../application/post-settlement.js';
import { getSettlementStatement } from '../application/settlement-statement.js';
import type { SettlementRepository } from '../application/settlement-ports.js';
import type { AtomicPostingExecutor } from '../../shared/infrastructure/atomic-posting.js';
import { uuidGenerator, systemClock } from '../../memberships/application/ports.js';

/** وابستگی‌های routeهای عملیاتی مالی. */
export interface FinancialOpsRoutesDeps {
  accountRepository: AccountRepository;
  journalEntryRepository: JournalEntryRepository;
  partyLedgerRepository: PartyLedgerRepository;
  fiscalPeriodRepository: FiscalPeriodRepository;
  reconciliationRepository: ReconciliationRepository;
  auditRepository: AuditRepository;
  journalReviewRepository: JournalReviewRepository;
  settlementRepository: SettlementRepository;
  atomicPosting: AtomicPostingExecutor;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ID = z.string().min(1).max(128);
const NON_NEGATIVE = z.string().regex(/^(?:0|[1-9]\d*)$/, 'مبلغ باید عدد صحیح نامنفی ریالی باشد.');
const DATE = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'تاریخ نامعتبر است.');
const uuid = (): string => crypto.randomUUID();

function orgId(request: FastifyRequest): string {
  const header = request.headers['x-organization-id'];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new FinancialError('ORGANIZATION_ID_REQUIRED', 'هدر x-organization-id الزامی است.', 401);
  }
  return value.trim();
}

/** بازیگر از توکن معتبر؛ اگر route در حالت بدون auth تست شود به ورودی برمی‌گردد. */
function actor(request: FastifyRequest, fallback?: string): string {
  const fromToken = request.user?.id;
  if (typeof fromToken === 'string' && fromToken.length > 0) return fromToken;
  if (fallback !== undefined && fallback.length > 0) return fallback;
  throw new FinancialError('ACTOR_REQUIRED', 'شناسهٔ کاربر انجام‌دهنده الزامی است.', 401);
}

function fail(error: unknown, reply: { code: (status: number) => unknown }): { error: { code: string; message: string } } {
  if (error instanceof FinancialError) {
    reply.code(error.status);
    return { error: { code: error.code, message: error.message } };
  }
  throw error;
}

function invalid(reply: { code: (status: number) => unknown }): { error: { code: string; message: string } } {
  reply.code(400);
  return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
}

function canReopen(request: FastifyRequest): boolean {
  const membership = request.membership;
  return membership !== undefined && membership !== null && (membership.role === 'owner' || membership.role === 'admin');
}

const periodCreateSchema = z.object({
  fiscalYear: z.coerce.number().int().min(1200).max(2500),
  sequence: z.coerce.number().int().min(1).max(12),
  label: z.string().min(1).max(200).optional(),
  startDate: DATE,
  endDate: DATE,
});

const countSchema = z.object({
  accountId: ID,
  witnessedBy: ID,
  location: z.string().min(1).max(200),
  method: z.string().min(1).max(64),
  ledgerAmountRial: NON_NEGATIVE,
  physicalAmountRial: NON_NEGATIVE,
  countedAt: DATE.optional(),
  note: z.string().max(500).optional(),
});

const adjustmentSchema = z.object({
  countId: ID,
  journalEntryId: ID,
  reason: z.string().min(3).max(500),
  approvedBy: ID.optional(),
});

const reviewSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'changes_requested']),
  comment: z.string().max(1000).optional(),
});

const stockSchema = z.object({
  lotId: ID,
  locationId: ID,
  weightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  direction: z.enum(['in', 'out']),
});

const settlementSchema = z.object({
  number: z.string().min(1).max(64),
  partyId: ID,
  date: DATE.optional(),
  method: z.enum(['cash', 'bank', 'gold']),
  amountRial: NON_NEGATIVE,
  description: z.string().max(500).optional(),
  postedBy: ID.optional(),
  idempotencyKey: z.string().min(1).max(128).optional(),
  debitAccountId: ID.optional(),
  goldAccountId: ID.optional(),
  goldWeightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/).optional(),
  goldFineness: z.coerce.number().int().min(1).max(1000).optional(),
  stock: stockSchema.optional(),
});

/** ثبت routeهای عملیاتی مالی. */
export function registerFinancialOpsRoutes(app: FastifyInstance, deps: FinancialOpsRoutesDeps): void {
  // ---------- دوره‌های حسابداری ----------
  app.get('/fiscal-periods', async (request, reply) => {
    try {
      const query = z.object({ fiscalYear: z.coerce.number().int().min(1200).max(2500).optional() }).parse(request.query ?? {});
      const organizationId = orgId(request);
      const periods = query.fiscalYear === undefined
        ? await deps.fiscalPeriodRepository.listByOrganization(organizationId)
        : await deps.fiscalPeriodRepository.listByYear(organizationId, query.fiscalYear);
      return { data: periods };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post('/fiscal-periods', async (request, reply) => {
    const parsed = periodCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const organizationId = orgId(request);
      const period = createFiscalPeriod({
        id: uuid(),
        organizationId,
        fiscalYear: parsed.data.fiscalYear,
        sequence: parsed.data.sequence,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        ...(parsed.data.label !== undefined ? { label: parsed.data.label } : {}),
      });
      await deps.fiscalPeriodRepository.create(period);
      reply.code(201);
      return { data: period };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/fiscal-periods/:id/close', async (request, reply) => {
    const parsed = z.object({ nextSequence: z.coerce.number().int().min(1).max(12), closedBy: ID.optional() }).safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const closed = await closeFiscalPeriodUseCase(
        {
          fiscalPeriodRepository: deps.fiscalPeriodRepository,
          journalEntryRepository: deps.journalEntryRepository,
          auditRepository: deps.auditRepository,
        },
        {
          organizationId: orgId(request),
          fiscalPeriodId: request.params.id,
          closedBy: actor(request, parsed.data.closedBy),
          nextSequence: parsed.data.nextSequence,
        },
      );
      return { data: closed };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/fiscal-periods/:id/reopen', async (request, reply) => {
    const parsed = z.object({ reason: z.string().min(3).max(500), reopenedBy: ID.optional() }).safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    if (!canReopen(request)) {
      reply.code(403);
      return { error: { code: 'PERIOD_REOPEN_FORBIDDEN', message: 'بازگشایی دوره فقط توسط مالک یا مدیر سازمان مجاز است.' } };
    }
    try {
      const reopened = await reopenFiscalPeriodUseCase(
        { fiscalPeriodRepository: deps.fiscalPeriodRepository, auditRepository: deps.auditRepository },
        {
          organizationId: orgId(request),
          fiscalPeriodId: request.params.id,
          actorId: actor(request, parsed.data.reopenedBy),
          reason: parsed.data.reason,
          hasPermission: true,
        },
      );
      return { data: reopened };
    } catch (error) {
      return fail(error, reply);
    }
  });

  // ---------- تطبیق (شمارش واقعی + adjustment) ----------
  app.get('/reconciliations/counts', async (request, reply) => {
    try {
      const counts = await deps.reconciliationRepository.listCountsByOrganization(orgId(request));
      return { data: counts };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post('/reconciliations/counts', async (request, reply) => {
    const parsed = countSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const organizationId = orgId(request);
      const count = await recordReconciliationCountUseCase(
        { reconciliationRepository: deps.reconciliationRepository, auditRepository: deps.auditRepository },
        {
          id: uuid(),
          organizationId,
          accountId: parsed.data.accountId,
          counterId: actor(request),
          witnessedBy: parsed.data.witnessedBy,
          countedAt: parsed.data.countedAt ?? systemClock.now().toISOString(),
          location: parsed.data.location,
          method: parsed.data.method,
          ledgerAmountRial: parsed.data.ledgerAmountRial,
          physicalAmountRial: parsed.data.physicalAmountRial,
          ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
        },
      );
      reply.code(201);
      return { data: count };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.get('/reconciliations/adjustments', async (request, reply) => {
    try {
      const adjustments = await deps.reconciliationRepository.listAdjustmentsByOrganization(orgId(request));
      return { data: adjustments };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post('/reconciliations/adjustments', async (request, reply) => {
    const parsed = adjustmentSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const adjustment = await createReconciliationAdjustmentUseCase(
        {
          reconciliationRepository: deps.reconciliationRepository,
          auditRepository: deps.auditRepository,
          journalEntryRepository: deps.journalEntryRepository,
        },
        {
          id: uuid(),
          organizationId: orgId(request),
          countId: parsed.data.countId,
          journalEntryId: parsed.data.journalEntryId,
          reason: parsed.data.reason,
          approvedBy: actor(request, parsed.data.approvedBy),
        },
      );
      reply.code(201);
      return { data: adjustment };
    } catch (error) {
      return fail(error, reply);
    }
  });

  // ---------- گزارش‌های حسابداری (فقط خواندنی، مشتق از دفتر) ----------
  app.get('/reports/accounting/trial-balance', async (request, reply) => {
    try {
      const query = z.object({ status: z.enum(['draft', 'posted', 'reversed']).optional() }).parse(request.query ?? {});
      const report = await getTrialBalance(
        { journalEntryRepository: deps.journalEntryRepository },
        { organizationId: orgId(request), ...(query.status !== undefined ? { status: query.status } : {}) },
      );
      return { data: report };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.get('/reports/accounting/party-ledger', async (request, reply) => {
    try {
      const query = z.object({ partyId: ID.optional() }).parse(request.query ?? {});
      const rows = await getPartyLedgerReport(
        { journalEntryRepository: deps.journalEntryRepository },
        { organizationId: orgId(request), ...(query.partyId !== undefined ? { partyId: query.partyId } : {}) },
      );
      return { data: rows };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.get('/reports/accounting/aging', async (request, reply) => {
    try {
      const query = z.object({ partyId: ID, asOfDate: DATE.optional() }).parse(request.query ?? {});
      const rows = await getAgingReport(
        { journalEntryRepository: deps.journalEntryRepository },
        {
          organizationId: orgId(request),
          partyId: query.partyId,
          asOfDate: query.asOfDate ?? systemClock.now().toISOString().slice(0, 10),
        },
      );
      return { data: rows };
    } catch (error) {
      return fail(error, reply);
    }
  });

  // ---------- بازبینی دفتر ----------
  app.get<{ Params: { id: string } }>('/journal-entries/:id/reviews', async (request, reply) => {
    try {
      const reviews = await deps.journalReviewRepository.listByJournalEntry(orgId(request), request.params.id);
      return { data: reviews };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/journal-entries/:id/reviews', async (request, reply) => {
    const parsed = reviewSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const review = await reviewJournalEntry(
        {
          journalEntryRepository: deps.journalEntryRepository,
          auditRepository: deps.auditRepository,
          journalReviewRepository: deps.journalReviewRepository,
        },
        {
          organizationId: orgId(request),
          journalEntryId: request.params.id,
          reviewerId: actor(request),
          decision: parsed.data.decision,
          ...(parsed.data.comment !== undefined ? { comment: parsed.data.comment } : {}),
          hasPermission: true,
        },
      );
      reply.code(201);
      return { data: review };
    } catch (error) {
      return fail(error, reply);
    }
  });

  // ---------- تسویه‌نامه‌ها (نوشتن فقط از مسیر اتمیک) ----------
  app.get('/settlements', async (request, reply) => {
    try {
      const items = await deps.settlementRepository.listByOrganization(orgId(request));
      return { data: items };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.get<{ Params: { id: string } }>('/settlements/:id', async (request, reply) => {
    try {
      if (UUID_RE.test(request.params.id) === false) return invalid(reply);
      const settlement = await deps.settlementRepository.findById(orgId(request), request.params.id);
      if (settlement === null) {
        reply.code(404);
        return { error: { code: 'SETTLEMENT_NOT_FOUND', message: 'تسویه‌نامه یافت نشد.' } };
      }
      return { data: settlement };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.post('/settlements', async (request, reply) => {
    const parsed = settlementSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const organizationId = orgId(request);
      const result = await postSettlementUseCase(
        {
          atomicPosting: deps.atomicPosting,
          accountRepository: deps.accountRepository,
          clock: systemClock,
          idGenerator: uuidGenerator,
        },
        {
          organizationId,
          number: parsed.data.number,
          partyId: parsed.data.partyId,
          ...(parsed.data.date !== undefined ? { date: new Date(parsed.data.date) } : {}),
          method: parsed.data.method,
          amountRial: parsed.data.amountRial,
          ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
          postedBy: actor(request, parsed.data.postedBy),
          ...(parsed.data.idempotencyKey !== undefined ? { idempotencyKey: parsed.data.idempotencyKey } : {}),
          ...(parsed.data.debitAccountId !== undefined ? { debitAccountId: parsed.data.debitAccountId } : {}),
          ...(parsed.data.goldAccountId !== undefined ? { goldAccountId: parsed.data.goldAccountId } : {}),
          ...(parsed.data.goldWeightG !== undefined ? { goldWeightG: parsed.data.goldWeightG } : {}),
          ...(parsed.data.goldFineness !== undefined ? { goldFineness: parsed.data.goldFineness } : {}),
          ...(parsed.data.stock !== undefined ? { stock: parsed.data.stock } : {}),
        },
      );
      // ردیف تسویه در همان تراکنش اتمیک نوشته شده است (PG یا in-memory target).
      if (!result.replayed) reply.code(201);
      return { data: result };
    } catch (error) {
      return fail(error, reply);
    }
  });

  app.get<{ Params: { id: string } }>('/parties/:id/settlement-statement', async (request, reply) => {
    try {
      const query = z.object({ from: DATE.optional(), to: DATE.optional() }).parse(request.query ?? {});
      const statement = await getSettlementStatement(
        { partyLedgerRepository: deps.partyLedgerRepository },
        {
          organizationId: orgId(request),
          partyId: request.params.id,
          ...(query.from !== undefined ? { from: query.from } : {}),
          ...(query.to !== undefined ? { to: query.to } : {}),
        },
      );
      return { data: statement };
    } catch (error) {
      return fail(error, reply);
    }
  });
}
