/**
 * Financial Accounting context — سال مالی و دوره‌های حسابداری.
 *
 * قراردادها:
 *  - هر دوره یک بازهٔ تاریخی مشخص دارد و وضعیت open/closed می‌گیرد.
 *  - ثبت دفتر در دورهٔ بسته ممنوع است (خطای دامنهٔ مشخص).
 *  - بازگشایی دوره فقط با permission صریح و یک ورودی audit انجام می‌شود.
 *  - بستن دوره فقط projection (carry-forward) تولید می‌کند؛ هیچ خط دفتری
 *    بازنویسی، حذف یا جابه‌جایی نمی‌شود.
 */

import { formatSignedAmountRial, parseAmountRial } from './amount.js';
import { FinancialError } from './errors.js';
import type { JournalEntry } from './journal-entry.js';

/** وضعیت یک دورهٔ حسابداری. */
export type FiscalPeriodStatus = 'open' | 'closed';

/** projection ماندهٔ دورهٔ بسته — هرگز روی خطوط دفتر نوشته نمی‌شود. */
export interface PeriodCarryForward {
  fromSequence: number;
  toSequence: number;
  debitRial: string;
  creditRial: string;
  netRial: string;
  journalEntryCount: number;
  journalEntryIds: readonly string[];
  projectedAt: string;
}

/** دورهٔ حسابداری یک سال مالی. */
export interface FiscalPeriod {
  id: string;
  organizationId: string;
  fiscalYear: number;
  sequence: number;
  label: string;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
  closedAt: string | null;
  closedBy: string | null;
  reopenReason: string | null;
  reopenedAt: string | null;
  reopenedBy: string | null;
  carryForward: PeriodCarryForward | null;
  createdAt: string;
}

/** ورودی ساخت دورهٔ باز. */
export interface CreateFiscalPeriodInput {
  id: string;
  organizationId: string;
  fiscalYear: number;
  sequence: number;
  label?: string;
  startDate: string;
  endDate: string;
  createdAt?: string;
}

/** مجموع‌های یک دورهٔ حسابداری. */
export interface PeriodTotals {
  debitRial: string;
  creditRial: string;
  netRial: string;
  lineCount: number;
  journalEntryIds: readonly string[];
}

const PERIOD_SEQUENCE_MIN = 1;
const PERIOD_SEQUENCE_MAX = 12;
const DAY_MS = 86_400_000;

/** بررسی شمارهٔ دوره (۱ تا ۱۲). */
function assertPeriodSequence(sequence: number): void {
  if (!Number.isInteger(sequence) || sequence < PERIOD_SEQUENCE_MIN || sequence > PERIOD_SEQUENCE_MAX) {
    throw new FinancialError('INVALID_PERIOD_SEQUENCE', 'شمارهٔ دوره باید عدد صحیح بین ۱ تا ۱۲ باشد.');
  }
}

/** بررسی بازهٔ تاریخی دوره. */
function assertPeriodRange(startDate: string, endDate: string): void {
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    throw new FinancialError('INVALID_PERIOD_RANGE', 'بازهٔ تاریخی دوره نامعتبر است.');
  }
  if (end < start) {
    throw new FinancialError('INVALID_PERIOD_RANGE', 'تاریخ پایان دوره نمی‌تواند پیش از تاریخ آغاز آن باشد.');
  }
}

/** ساخت دورهٔ باز. */
export function createFiscalPeriod(input: CreateFiscalPeriodInput): FiscalPeriod {
  assertPeriodSequence(input.sequence);
  assertPeriodRange(input.startDate, input.endDate);
  if (typeof input.id !== 'string' || input.id.trim().length === 0) {
    throw new FinancialError('INVALID_PERIOD_ID', 'شناسهٔ دوره نامعتبر است.');
  }
  if (typeof input.organizationId !== 'string' || input.organizationId.trim().length === 0) {
    throw new FinancialError('INVALID_ORGANIZATION_ID', 'شناسهٔ سازمان نامعتبر است.');
  }
  // سال مالی هم شمسی (۱۴۰۰+) و هم میلادی (۲۰۲۶+) را می‌پذیرد.
  if (!Number.isInteger(input.fiscalYear) || input.fiscalYear < 1200 || input.fiscalYear > 2500) {
    throw new FinancialError('INVALID_FISCAL_YEAR', 'سال مالی نامعتبر است.');
  }
  const label = input.label ?? `سال مالی ${input.fiscalYear} — دورهٔ ${input.sequence}`;
  return {
    id: input.id,
    organizationId: input.organizationId,
    fiscalYear: input.fiscalYear,
    sequence: input.sequence,
    label,
    startDate: input.startDate,
    endDate: input.endDate,
    status: 'open',
    closedAt: null,
    closedBy: null,
    reopenReason: null,
    reopenedAt: null,
    reopenedBy: null,
    carryForward: null,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

/** آیا تاریخ دفتر در بازهٔ دوره (هر دو سر، جمع‌شده) قرار دارد؟ */
export function periodContainsDate(period: FiscalPeriod, journalDate: string): boolean {
  const date = Date.parse(journalDate);
  if (Number.isNaN(date)) return false;
  const start = Date.parse(period.startDate);
  const end = Date.parse(period.endDate) + DAY_MS - 1;
  return date >= start && date <= end;
}

/**
 * ثبت دفتر در دورهٔ بسته ممنوع است؛ دفتر خارج از بازه نیز پذیرفته نمی‌شود.
 */
export function assertPeriodAllowsPosting(period: FiscalPeriod, journalDate: string): void {
  if (period.status === 'closed') {
    throw new FinancialError('JOURNAL_IN_CLOSED_PERIOD', `دفتر ورودی نمی‌تواند در دورهٔ بسته «${period.label}» ثبت شود.`);
  }
  if (!periodContainsDate(period, journalDate)) {
    throw new FinancialError('JOURNAL_OUTSIDE_PERIOD', `تاریخ دفتر در بازهٔ دورهٔ «${period.label}» قرار نمی‌گیرد.`);
  }
}

/** بازگشایی دوره فقط با permission صریح مجاز است. */
export function assertReopenPermission(actorId: string, hasPermission: boolean): void {
  if (typeof actorId !== 'string' || actorId.trim().length === 0) {
    throw new FinancialError('INVALID_REVIEWER', 'شناسهٔ بازگشایی‌کننده نامعتبر است.');
  }
  if (hasPermission !== true) {
    throw new FinancialError('PERIOD_REOPEN_FORBIDDEN', 'بازگشایی دورهٔ بسته فقط با permission صریح «fiscal-period:reopen» مجاز است.');
  }
}

/** بازگشایی بدون audit قابل انجام نیست. */
export function assertReopenAudit(auditEntryId: string): void {
  if (typeof auditEntryId !== 'string' || auditEntryId.trim().length === 0) {
    throw new FinancialError('PERIOD_REOPEN_AUDIT_REQUIRED', 'بازگشایی دوره باید یک ورودی audit ثبت کند.');
  }
}

/** بستن دوره: فقط وضعیت و projection تغییر می‌کند. */
export function closeFiscalPeriod(
  period: FiscalPeriod,
  totals: PeriodTotals,
  carryForward: PeriodCarryForward,
  closedAt: string,
  closedBy: string,
): FiscalPeriod {
  if (period.status === 'closed') {
    throw new FinancialError('PERIOD_ALREADY_CLOSED', `دورهٔ «${period.label}» از قبل بسته شده است.`);
  }
  if (typeof closedBy !== 'string' || closedBy.trim().length === 0) {
    throw new FinancialError('INVALID_CLOSED_BY', 'شناسهٔ بستن‌کننده دوره نامعتبر است.');
  }
  if (totals.debitRial !== totals.creditRial) {
    throw new FinancialError('UNBALANCED_PERIOD_CLOSE', `دوره نمی‌تواند بسته شود: مجموع بدهکار ${totals.debitRial} ریال و بستانکار ${totals.creditRial} ریال برابر نیست.`);
  }
  return {
    ...period,
    status: 'closed',
    closedAt,
    closedBy,
    carryForward,
  };
}

/** بازگشایی دوره؛ auditEntryId الزامی است و در خود دوره نگه داشته می‌شود. */
export function reopenFiscalPeriod(
  period: FiscalPeriod,
  input: { actorId: string; reason: string; auditEntryId: string; reopenedAt: string },
): FiscalPeriod {
  if (period.status !== 'closed') {
    throw new FinancialError('PERIOD_NOT_CLOSED', `دورهٔ «${period.label}» بسته نشده است و بازگشایی لازم نیست.`);
  }
  assertReopenAudit(input.auditEntryId);
  if (typeof input.reason !== 'string' || input.reason.trim().length < 3) {
    throw new FinancialError('INVALID_REOPEN_REASON', 'دلیل بازگشایی دوره نامعتبر است.');
  }
  return {
    ...period,
    status: 'open',
    reopenReason: input.reason,
    reopenedAt: input.reopenedAt,
    reopenedBy: input.actorId,
  };
}

/** محاسبهٔ مجموع‌های دوره از خطوط دفترهای posted. */
export function computePeriodTotals(entries: readonly JournalEntry[]): PeriodTotals {
  let debit = 0n;
  let credit = 0n;
  let lineCount = 0;
  const journalEntryIds: string[] = [];
  for (const entry of entries) {
    if (entry.status !== 'posted') continue;
    journalEntryIds.push(entry.id);
    for (const line of entry.lines) {
      const amount = parseAmountRial(line.amountRial);
      lineCount += 1;
      if (line.direction === 'debit') {
        debit += amount;
      } else {
        credit += amount;
      }
    }
  }
  return {
    debitRial: debit.toString(),
    creditRial: credit.toString(),
    netRial: formatSignedAmountRial(debit - credit),
    lineCount,
    journalEntryIds,
  };
}

/** projection مانده به دورهٔ بعد — داده است، نه دستکاری روی دفتر. */
export function buildCarryForward(
  period: FiscalPeriod,
  totals: PeriodTotals,
  nextSequence: number,
  projectedAt: string,
): PeriodCarryForward {
  assertPeriodSequence(nextSequence);
  return {
    fromSequence: period.sequence,
    toSequence: nextSequence,
    debitRial: totals.debitRial,
    creditRial: totals.creditRial,
    netRial: totals.netRial,
    journalEntryCount: totals.journalEntryIds.length,
    journalEntryIds: totals.journalEntryIds,
    projectedAt,
  };
}

/** تأیید اینکه projection با خطوط دفتر یکی است (بدون تغییر خطوط). */
export function assertCarryForwardMatches(entries: readonly JournalEntry[], projection: PeriodCarryForward): void {
  const totals = computePeriodTotals(entries);
  if (totals.debitRial !== projection.debitRial || totals.creditRial !== projection.creditRial) {
    throw new FinancialError('CARRY_FORWARD_MISMATCH', 'projection مانده با مجموع خطوط دوره یکی نیست.');
  }
  if (totals.journalEntryIds.length !== projection.journalEntryIds.length) {
    throw new FinancialError('CARRY_FORWARD_MISMATCH', 'تعداد دفترهای projection با دوره یکی نیست.');
  }
}
