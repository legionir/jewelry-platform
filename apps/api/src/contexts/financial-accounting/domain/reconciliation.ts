/**
 * Financial Accounting context — شمارش واقعی و تطبیق (reconciliation).
 *
 * قراردادها:
 *  - هر شمارش شمارش‌کننده، تأییدکننده، زمان، مکان، روش و دو مقدار
 *    (ledger و واقعی) را ثبت می‌کند.
 *  - مغایرت هرگز با ویرایش مستقیم مقدار ledger حل نمی‌شود؛ به adjustment
 *    با reason و approval تبدیل می‌شود.
 */

import { formatSignedAmountRial, parseAmountRial } from './amount.js';
import { FinancialError } from './errors.js';

/** وضعیت یک شمارش. */
export type ReconciliationStatus = 'matched' | 'variance';

/** یک شمارش واقعی. */
export interface ReconciliationCount {
  id: string;
  organizationId: string;
  accountId: string;
  countedAt: string;
  countedBy: string;
  witnessedBy: string;
  location: string;
  method: string;
  ledgerAmountRial: string;
  physicalAmountRial: string;
  differenceRial: string;
  status: ReconciliationStatus;
  adjustmentId: string | null;
  note?: string;
}

/** adjustment ایجادشده برای بستن یک مغایرت. */
export interface ReconciliationAdjustment {
  id: string;
  organizationId: string;
  countId: string;
  journalEntryId: string;
  amountRial: string;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

/** ورودی ساخت شمارش. */
export interface RecordCountInput {
  id: string;
  organizationId: string;
  accountId: string;
  counterId: string;
  witnessedBy: string;
  countedAt: string;
  location: string;
  method: string;
  ledgerAmountRial: string;
  physicalAmountRial: string;
  note?: string;
}

/** ورودی ساخت adjustment. */
export interface CreateAdjustmentInput {
  id: string;
  organizationId: string;
  countId: string;
  journalEntryId: string;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

function assertNonEmpty(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new FinancialError('INVALID_RECONCILIATION_FIELD', `فیلد «${field}» نامعتبر است.`);
  }
}

function assertNonNegativeAmount(value: string, field: string): void {
  const amount = parseAmountRial(value);
  if (amount < 0n) {
    throw new FinancialError('INVALID_RECONCILIATION_AMOUNT', `مقدار «${field}» نمی‌تواند منفی باشد.`);
  }
}

/** ثبت شمارش واقعی؛ مقدار ledger فقط خوانده و نگه داشته می‌شود. */
export function recordCount(input: RecordCountInput): ReconciliationCount {
  assertNonEmpty(input.id, 'id');
  assertNonEmpty(input.organizationId, 'organizationId');
  assertNonEmpty(input.accountId, 'accountId');
  assertNonEmpty(input.counterId, 'counterId');
  assertNonEmpty(input.witnessedBy, 'witnessedBy');
  assertNonEmpty(input.location, 'location');
  assertNonEmpty(input.method, 'method');
  assertNonNegativeAmount(input.ledgerAmountRial, 'ledgerAmountRial');
  assertNonNegativeAmount(input.physicalAmountRial, 'physicalAmountRial');
  const ledger = parseAmountRial(input.ledgerAmountRial);
  const physical = parseAmountRial(input.physicalAmountRial);
  const difference = physical - ledger;
  return {
    id: input.id,
    organizationId: input.organizationId,
    accountId: input.accountId,
    countedAt: input.countedAt,
    countedBy: input.counterId,
    witnessedBy: input.witnessedBy,
    location: input.location,
    method: input.method,
    ledgerAmountRial: input.ledgerAmountRial,
    physicalAmountRial: input.physicalAmountRial,
    differenceRial: formatSignedAmountRial(difference),
    status: difference === 0n ? 'matched' : 'variance',
    adjustmentId: null,
    ...(input.note !== undefined ? { note: input.note } : {}),
  };
}

/** adjustment فقط برای مغایرت مجاز است. */
export function assertCountHasVariance(count: ReconciliationCount): void {
  if (count.status === 'matched') {
    throw new FinancialError('RECONCILIATION_ALREADY_MATCHED', 'این شمارش مغایرت ندارد؛ adjustment ایجاد نمی‌شود.');
  }
}

/** ساخت adjustment؛ مقدار ledger هرگز تغییر نمی‌کند. */
export function createAdjustment(count: ReconciliationCount, input: CreateAdjustmentInput): ReconciliationAdjustment {
  assertCountHasVariance(count);
  if (typeof input.reason !== 'string' || input.reason.trim().length < 3) {
    throw new FinancialError('ADJUSTMENT_REASON_REQUIRED', 'هر adjustment باید دلیل مشخصی داشته باشد.');
  }
  if (typeof input.approvedBy !== 'string' || input.approvedBy.trim().length === 0) {
    throw new FinancialError('INVALID_APPROVER', 'شناسهٔ تأییدکنندهٔ adjustment نامعتبر است.');
  }
  if (typeof input.journalEntryId !== 'string' || input.journalEntryId.trim().length === 0) {
    throw new FinancialError('INVALID_ADJUSTMENT_JOURNAL', 'adjustment باید به یک دفتر ورودی ارجاع دهد.');
  }
  // differenceRial علامت‌دار است (کسری منفی)؛ اندازهٔ adjustment بدون علامت است.
  const magnitude = count.differenceRial.startsWith('-') ? count.differenceRial.slice(1) : count.differenceRial;
  const amount = parseAmountRial(magnitude);
  if (amount === 0n) {
    throw new FinancialError('RECONCILIATION_ALREADY_MATCHED', 'این شمارش مغایرت ندارد؛ adjustment ایجاد نمی‌شود.');
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    countId: input.countId,
    journalEntryId: input.journalEntryId,
    amountRial: amount.toString(),
    reason: input.reason.trim(),
    approvedBy: input.approvedBy,
    createdAt: input.createdAt,
  };
}

/** تأیید اینکه مقدار ledger در ثبت شمارش تغییر نکرده است. */
export function assertLedgerAmountUnchanged(count: ReconciliationCount, currentLedgerAmountRial: string): void {
  if (count.ledgerAmountRial !== currentLedgerAmountRial) {
    throw new FinancialError('LEDGER_AMOUNT_MUTATED', 'مقدار ledger در ثبت شمارش تغییر کرده است؛ adjustment باید از طریق دفتر انجام شود.');
  }
}

/** تأیید اینکه adjustment دقیقاً برابر با اندازهٔ مغایرت است. */
export function assertAdjustmentMatchesVariance(adjustment: ReconciliationAdjustment, count: ReconciliationCount): void {
  // differenceRial علامت‌دار است (کسری منفی)؛ فقط اندازهٔ آن با adjustment مقایسه می‌شود.
  const magnitude = count.differenceRial.startsWith('-') ? count.differenceRial.slice(1) : count.differenceRial;
  const expected = parseAmountRial(magnitude);
  if (adjustment.amountRial !== expected.toString()) {
    throw new FinancialError('ADJUSTMENT_AMOUNT_MISMATCH', 'مقدار adjustment با اندازهٔ مغایرت یکی نیست.');
  }
}
