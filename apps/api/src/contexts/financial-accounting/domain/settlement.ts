/**
 * Financial Accounting context — تسویه‌نامهٔ طرف‌حساب (settlement).
 *
 * تسویه یعنی ثبت دریافت/تهاتر بدهی طرف‌حساب با یکی از روش‌های نقد، بانک یا
 * طلا. این سند فقط ثبت حسابداری سازمان خودش است (سند دفتر دوطرفه + در صورت
 * طلا یک حرکت ورود فلز)؛ هیچ تسویهٔ بین‌سازمانی، escrow یا کمیسیون پلتفرم
 * اینجا مدل نمی‌شود. صورت‌حساب تسویه (settlement statement) فقط خواندنی و
 * مشتق از زیرمجموعهٔ طرف‌حساب است.
 */

import { formatSignedAmountRial, parseAmountRial } from './amount.js';
import { FinancialError } from './errors.js';
import type { PartyLedgerEntry } from './party-subledger.js';

/** روش تسویه. */
export const SETTLEMENT_METHODS = ['cash', 'bank', 'gold'] as const;

export type SettlementMethod = (typeof SETTLEMENT_METHODS)[number];

/** سربرگ تسویه‌نامه. */
export interface Settlement {
  id: string;
  organizationId: string;
  number: string;
  partyId: string;
  /** تاریخ سند به ISO (YYYY-MM-DD یا ISO کامل). */
  date: string;
  method: SettlementMethod;
  amountRial: string;
  description: string;
  journalEntryId: string;
  metalMovementId: string | null;
  stockMovementId: string | null;
  postedBy: string;
  createdAt: string;
}

/** ورودی ساخت تسویه‌نامه. */
export interface CreateSettlementInput {
  id: string;
  organizationId: string;
  number: string;
  partyId: string;
  date: string;
  method: SettlementMethod;
  amountRial: string;
  description?: string;
  journalEntryId: string;
  metalMovementId?: string | null;
  stockMovementId?: string | null;
  postedBy: string;
  createdAt?: string;
}

/** ساخت و اعتبارسنجی تسویه‌نامه (بدون side-effect). */
export function createSettlement(input: CreateSettlementInput): Settlement {
  if (typeof input.number !== 'string' || input.number.trim().length < 1 || input.number.trim().length > 64) {
    throw new FinancialError('INVALID_SETTLEMENT_NUMBER', 'شمارهٔ تسویه‌نامه نامعتبر است.');
  }
  if (typeof input.partyId !== 'string' || input.partyId.trim().length === 0) {
    throw new FinancialError('INVALID_SETTLEMENT_PARTY', 'شناسهٔ طرف‌حساب تسویه‌نامه الزامی است.');
  }
  if (Number.isNaN(Date.parse(input.date))) {
    throw new FinancialError('INVALID_SETTLEMENT_DATE', 'تاریخ تسویه‌نامه نامعتبر است.');
  }
  if (!SETTLEMENT_METHODS.includes(input.method)) {
    throw new FinancialError('INVALID_SETTLEMENT_METHOD', 'روش تسویه باید cash، bank یا gold باشد.');
  }
  if (parseAmountRial(input.amountRial) <= 0n) {
    throw new FinancialError('INVALID_SETTLEMENT_AMOUNT', 'مبلغ تسویه‌نامه باید بزرگ‌تر از صفر باشد.');
  }
  if (typeof input.postedBy !== 'string' || input.postedBy.trim().length === 0) {
    throw new FinancialError('INVALID_POSTED_BY', 'شناسهٔ ثبت‌کننده نامعتبر است.');
  }
  if (input.method === 'gold' && (input.metalMovementId ?? null) === null) {
    throw new FinancialError('GOLD_MOVEMENT_REQUIRED', 'تسویه با طلا باید حرکت فلز متناظر داشته باشد.');
  }
  const createdAt = input.createdAt ?? new Date().toISOString();
  const description = (input.description ?? '').trim();
  return {
    id: input.id,
    organizationId: input.organizationId,
    number: input.number.trim(),
    partyId: input.partyId,
    date: input.date,
    method: input.method,
    amountRial: input.amountRial,
    description: description.length > 500 ? description.slice(0, 500) : description,
    journalEntryId: input.journalEntryId,
    metalMovementId: input.metalMovementId ?? null,
    stockMovementId: input.stockMovementId ?? null,
    postedBy: input.postedBy,
    createdAt,
  };
}

/** یک ردیف صورت‌حساب تسویه (خواندنی). */
export interface SettlementStatementRow {
  postedAt: string;
  journalEntryId: string;
  direction: 'debit' | 'credit';
  amountRial: string;
  description: string;
  /** ماندهٔ حساب دریافتنی طرف‌حساب پس از این ردیف (debit = افزایش بدهی طرف). */
  balanceRial: string;
}

/** صورت‌حساب تسویهٔ طرف‌حساب (فقط خواندنی؛ مشتق از زیرمجموعه). */
export interface SettlementStatement {
  partyId: string;
  from: string | null;
  to: string | null;
  openingBalanceRial: string;
  rows: SettlementStatementRow[];
  closingBalanceRial: string;
}

/** ساخت صورت‌حساب تسویه از ورودی‌های زیرمجموعهٔ یک طرف‌حساب. */
export function buildSettlementStatement(input: {
  partyId: string;
  entries: readonly PartyLedgerEntry[];
  from?: string;
  to?: string;
}): SettlementStatement {
  if (input.from !== undefined && Number.isNaN(Date.parse(input.from))) {
    throw new FinancialError('INVALID_STATEMENT_FROM', 'تاریخ شروع صورت‌حساب نامعتبر است.');
  }
  if (input.to !== undefined && Number.isNaN(Date.parse(input.to))) {
    throw new FinancialError('INVALID_STATEMENT_TO', 'تاریخ پایان صورت‌حساب نامعتبر است.');
  }
  const fromMs = input.from === undefined ? null : Date.parse(input.from);
  const toMs = input.to === undefined ? null : Date.parse(input.to);
  if (fromMs !== null && toMs !== null && fromMs > toMs) {
    throw new FinancialError('INVALID_STATEMENT_RANGE', 'تاریخ شروع صورت‌حساب نباید بعد از تاریخ پایان باشد.');
  }

  const sorted = [...input.entries]
    .filter((entry) => entry.partyId === input.partyId)
    .sort((left, right) => Date.parse(left.postedAt) - Date.parse(right.postedAt));

  let balance = 0n;
  const rows: SettlementStatementRow[] = [];
  for (const entry of sorted) {
    const postedMs = Date.parse(entry.postedAt);
    const amount = parseAmountRial(entry.amountRial);
    const delta = entry.direction === 'debit' ? amount : -amount;
    if (fromMs !== null && postedMs < fromMs) {
      balance += delta;
      continue;
    }
    if (toMs !== null && postedMs > toMs) {
      continue;
    }
    balance += delta;
    rows.push({
      postedAt: entry.postedAt,
      journalEntryId: entry.journalEntryId,
      direction: entry.direction,
      amountRial: entry.amountRial,
      description: entry.description,
      balanceRial: formatSignedAmountRial(balance),
    });
  }
  return {
    partyId: input.partyId,
    from: input.from ?? null,
    to: input.to ?? null,
    openingBalanceRial: formatSignedAmountRial(balance - rows.reduce((total, row) => {
      const amount = parseAmountRial(row.amountRial);
      return total + (row.direction === 'debit' ? amount : -amount);
    }, 0n)),
    rows,
    closingBalanceRial: formatSignedAmountRial(balance),
  };
}
