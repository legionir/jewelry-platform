/**
 * Financial Accounting context — دفتر ورودی دوطرفه (double-entry journal).
 *
 * قراردادهای غیرقابل مذاکره:
 *  - هر دفتر posted باید متوازن باشد (جمع بدهکار = جمع بستانکار).
 *  - دفتر posted غیرقابل ویرایش/حذف است؛ اصلاح فقط با reversal.
 *  - مبلغ‌ها همیشه رشتهٔ عدد صحیح ریال‌اند.
 */

import { parseAmountRial } from './amount.js';
import {
  FinancialError,
  AlreadyPostedError,
  AlreadyReversedError,
  UnbalancedJournalError,
} from './errors.js';

/** تبدیل string عدد صحیح ریال به BigInt. */
export function parseRial(value: string): bigint {
  return parseAmountRial(value);
}

/** بررسی اینکه مبلغ رشتهٔ عدد صحیح است (بدون تبدیل). */
export function assertRial(value: string): void {
  parseAmountRial(value);
}

/** آیا مبلغ صفر است؟ */
export function isZeroRial(value: string): boolean {
  return parseAmountRial(value) === 0n;
}

/** جهت یک خط دفتر ورودی. */
export type JournalDirection = 'debit' | 'credit';

/** وضعیت دفتر ورودی. */
export type JournalStatus = 'draft' | 'posted' | 'reversed';

/** یک خط دفتر ورودی. */
export interface JournalLine {
  accountId: string;
  direction: JournalDirection;
  amountRial: string;
  description: string;
  partyId?: string;
}

/** دفتر ورودی. */
export interface JournalEntry {
  id: string;
  organizationId: string;
  number: string;
  date: string;
  description: string;
  lines: JournalLine[];
  status: JournalStatus;
  reversalOfId: string | null;
  postedAt: string | null;
  postedBy: string | null;
  createdAt: string;
}

/** ورودی ساخت دفتر ورودی. */
export interface CreateJournalEntryInput {
  id: string;
  organizationId: string;
  number: string;
  date: string;
  description: string;
  lines: readonly JournalLine[];
}

/** بررسی فرمت شمارهٔ دفتر ورودی. */
function assertEntryNumber(number: string): void {
  if (typeof number !== 'string' || number.trim().length < 1 || number.trim().length > 64) {
    throw new FinancialError('INVALID_JOURNAL_NUMBER', 'شمارهٔ دفتر ورودی نامعتبر است.');
  }
}

/** بررسی تاریخ دفتر ورودی. */
function assertEntryDate(date: string): void {
  if (typeof date !== 'string' || Number.isNaN(Date.parse(date))) {
    throw new FinancialError('INVALID_JOURNAL_DATE', 'تاریخ دفتر ورودی نامعتبر است.');
  }
}

/** بررسی یک خط دفتر ورودی. */
function assertLine(line: JournalLine): void {
  if (typeof line.accountId !== 'string' || line.accountId.trim().length === 0) {
    throw new FinancialError('INVALID_LINE_ACCOUNT', 'شناسهٔ حساب در خط دفتر ورودی نامعتبر است.');
  }
  if (line.direction !== 'debit' && line.direction !== 'credit') {
    throw new FinancialError('INVALID_LINE_DIRECTION', 'جهت خط دفتر ورودی باید debit یا credit باشد.');
  }
  if (line.partyId !== undefined && (typeof line.partyId !== 'string' || line.partyId.trim().length === 0)) {
    throw new FinancialError('INVALID_LINE_PARTY', 'شناسهٔ طرف‌حساب در خط دفتر ورودی نامعتبر است.');
  }
  assertRial(line.amountRial);
  if (isZeroRial(line.amountRial)) {
    throw new FinancialError('ZERO_LINE_AMOUNT', 'مبلغ خط دفتر ورودی باید بزرگ‌تر از صفر باشد.');
  }
  if (typeof line.description !== 'string' || line.description.trim().length > 500) {
    throw new FinancialError('INVALID_LINE_DESCRIPTION', 'توضیح خط دفتر ورودی نامعتبر است.');
  }
}

/** جمع بدهکار و بستانکار یک دفتر. */
export interface JournalTotals {
  debitRial: string;
  creditRial: string;
}

/** محاسبه مجموع‌های دفتر ورودی. */
export function computeJournalTotals(lines: readonly JournalLine[]): JournalTotals {
  let debit = 0n;
  let credit = 0n;
  for (const line of lines) {
    const amount = parseRial(line.amountRial);
    if (line.direction === 'debit') {
      debit += amount;
    } else {
      credit += amount;
    }
  }
  return { debitRial: debit.toString(), creditRial: credit.toString() };
}

/** آیا دفتر متوازن است؟ */
export function isBalanced(lines: readonly JournalLine[]): boolean {
  const totals = computeJournalTotals(lines);
  return totals.debitRial === totals.creditRial;
}

/** ساخت دفتر ورودی در وضعیت draft. */
export function createJournalEntry(input: CreateJournalEntryInput): JournalEntry {
  assertEntryNumber(input.number);
  assertEntryDate(input.date);
  if (typeof input.description !== 'string' || input.description.trim().length > 500) {
    throw new FinancialError('INVALID_JOURNAL_DESCRIPTION', 'توضیح دفتر ورودی نامعتبر است.');
  }
  if (!Array.isArray(input.lines) || input.lines.length < 2) {
    throw new FinancialError('INSUFFICIENT_LINES', 'دفتر ورودی باید حداقل دو خط داشته باشد.');
  }
  for (const line of input.lines) {
    assertLine(line);
  }
  const totals = computeJournalTotals(input.lines);
  if (!isBalanced(input.lines)) {
    throw new UnbalancedJournalError(totals.debitRial, totals.creditRial);
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    number: input.number,
    date: input.date,
    description: input.description,
    lines: input.lines.map((line) => ({ ...line })),
    status: 'draft',
    reversalOfId: null,
    postedAt: null,
    postedBy: null,
    createdAt: new Date().toISOString(),
  };
}

/** انتقال دفتر از draft به posted. */
export function postJournalEntry(entry: JournalEntry, postedAt: Date, postedBy: string): JournalEntry {
  if (entry.status === 'posted') {
    throw new AlreadyPostedError(entry.id);
  }
  if (entry.status === 'reversed') {
    throw new FinancialError('REVERSED_ENTRY_NOT_POSTABLE', 'دفتر معکوس‌شده قابل ثبت نیست.');
  }
  if (typeof postedBy !== 'string' || postedBy.trim().length === 0) {
    throw new FinancialError('INVALID_POSTED_BY', 'شناسهٔ ثبت‌کننده نامعتبر است.');
  }
  return {
    ...entry,
    status: 'posted',
    postedAt: postedAt.toISOString(),
    postedBy,
  };
}

/** ساخت دفتر معکوس برای یک دفتر posted. */
export interface CreateReversalInput {
  id: string;
  organizationId: string;
  original: JournalEntry;
  postedAt: Date;
  postedBy: string;
}

/** ساخت دفتر معکوس؛ خطوط اصلی جهت‌ها عوض می‌شوند. */
export function createReversal(input: CreateReversalInput, existingReversals: readonly JournalEntry[]): JournalEntry {
  if (input.original.status !== 'posted') {
    throw new FinancialError('ORIGINAL_NOT_POSTED', 'فقط دفتر posted قابل معکوس‌کردن است.');
  }
  if (existingReversals.length > 0) {
    throw new AlreadyReversedError(input.original.id);
  }
  const lines = input.original.lines.map((line) => ({
    accountId: line.accountId,
    direction: (line.direction === 'debit' ? 'credit' : 'debit') as JournalDirection,
    amountRial: line.amountRial,
    description: line.description,
    ...(line.partyId !== undefined ? { partyId: line.partyId } : {}),
  }));
  return {
    id: input.id,
    organizationId: input.organizationId,
    number: `REV-${input.original.number}`,
    date: input.original.date,
    description: `معکوس‌کردن دفتر ${input.original.number}`,
    lines,
    status: 'posted',
    reversalOfId: input.original.id,
    postedAt: input.postedAt.toISOString(),
    postedBy: input.postedBy,
    createdAt: new Date().toISOString(),
  };
}

/** بررسی اینکه دفتر posted و قابل ویرایش نیست. */
export function assertEntryImmutable(entry: JournalEntry): void {
  if (entry.status === 'posted' || entry.status === 'reversed') {
    throw new FinancialError('POSTED_ENTRY_IMMUTABLE', 'دفتر ثبت‌شده قابل ویرایش یا حذف نیست؛ فقط با reversal اصلاح می‌شود.');
  }
}

/** بررسی اینکه خطوط یک دفتر معکوس، دقیقاً مخالف دفتر اصلی‌اند. */
export function assertReversalMirrors(original: JournalEntry, reversal: JournalEntry): void {
  if (reversal.lines.length !== original.lines.length) {
    throw new FinancialError('REVERSAL_MISMATCH', 'تعداد خطوط دفتر معکوس با دفتر اصلی یکی نیست.');
  }
  for (let index = 0; index < original.lines.length; index += 1) {
    const originalLine = original.lines[index];
    const reversalLine = reversal.lines[index];
    if (originalLine.accountId !== reversalLine.accountId) {
      throw new FinancialError('REVERSAL_MISMATCH', 'حساب خطوط دفتر معکوس با دفتر اصلی یکی نیست.');
    }
    if (originalLine.direction === reversalLine.direction) {
      throw new FinancialError('REVERSAL_MISMATCH', 'جهت خطوط دفتر معکوس با دفتر اصلی مخالف است.');
    }
    if (originalLine.amountRial !== reversalLine.amountRial) {
      throw new FinancialError('REVERSAL_MISMATCH', 'مبلغ خطوط دفتر معکوس با دفتر اصلی یکی نیست.');
    }
  }
}

/** جمع صافِ اثر یک دفتر و معکوسش روی یک حساب. */
export function netEffectOnAccount(original: JournalEntry, reversal: JournalEntry): Record<string, string> {
  const net = new Map<string, bigint>();
  const apply = (entry: JournalEntry, sign: 1 | -1): void => {
    for (const line of entry.lines) {
      const amount = parseRial(line.amountRial);
      const delta = line.direction === 'debit' ? amount : -amount;
      net.set(line.accountId, (net.get(line.accountId) ?? 0n) + (sign === 1 ? delta : -delta));
    }
  };
  apply(original, 1);
  apply(reversal, 1);
  const result: Record<string, string> = {};
  for (const [accountId, value] of net.entries()) {
    if (value !== 0n) {
      result[accountId] = value.toString();
    }
  }
  return result;
}

/** بررسی اینکه مجموع صافِ دفتر و معکوسش برای همهٔ حساب‌ها صفر است. */
export function assertReversalNeutralizes(original: JournalEntry, reversal: JournalEntry): void {
  const net = netEffectOnAccount(original, reversal);
  for (const value of Object.values(net)) {
    if (value !== '0') {
      throw new FinancialError('REVERSAL_NOT_NEUTRAL', 'دفتر معکوس اثر خالص صفر روی حساب‌ها ندارد.');
    }
  }
}

/** بررسی اینکه یک دفتر ورودی دارای خطوط معتبر و متوازن است. */
export function assertEntryBalanced(entry: JournalEntry): void {
  if (!isBalanced(entry.lines)) {
    throw new UnbalancedJournalError(
      computeJournalTotals(entry.lines).debitRial,
      computeJournalTotals(entry.lines).creditRial,
    );
  }
}

/** بررسی مبلغ‌ها به‌صورت رشتهٔ عدد صحیح. */
export function assertAmountsAreIntegerStrings(lines: readonly JournalLine[]): void {
  for (const line of lines) {
    assertRial(line.amountRial);
  }
}

/** جمع بدهکار و بستانکار به‌صورت رشتهٔ عدد صحیح. */
export function sumDebits(lines: readonly JournalLine[]): string {
  return computeJournalTotals(lines).debitRial;
}

/** جمع بستانکار به‌صورت رشتهٔ عدد صحیح. */
export function sumCredits(lines: readonly JournalLine[]): string {
  return computeJournalTotals(lines).creditRial;
}

/** بررسی عدم وجود مبلغ صفر در خطوط. */
export function assertNoZeroAmounts(lines: readonly JournalLine[]): void {
  for (const line of lines) {
    if (isZeroRial(line.amountRial)) {
      throw new FinancialError('ZERO_LINE_AMOUNT', 'مبلغ خط دفتر ورودی باید بزرگ‌تر از صفر باشد.');
    }
  }
}

/** بررسی تاریخ معکوس‌کردن. */
export function assertReversalDate(reversal: JournalEntry): void {
  if (reversal.postedAt === null) {
    throw new FinancialError('REVERSAL_NOT_POSTED', 'دفتر معکوس باید posted باشد.');
  }
}

/** بررسی اینکه دفتر معکوس، اصل را ارجاع می‌دهد. */
export function assertReversalReference(reversal: JournalEntry): void {
  if (reversal.reversalOfId === null) {
    throw new FinancialError('REVERSAL_WITHOUT_REFERENCE', 'دفتر معکوس باید به دفتر اصلی ارجاع دهد.');
  }
}

/** بررسی اینکه دفتر معکوس، خودش معکوس نشده است. */
export function assertNotSelfReversed(reversal: JournalEntry): void {
  if (reversal.reversalOfId === reversal.id) {
    throw new FinancialError('SELF_REVERSAL', 'دفتر نمی‌تواند خودش را معکوس کند.');
  }
}
