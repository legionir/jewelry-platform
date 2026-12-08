/**
 * Financial Accounting context — زیرمجموعهٔ طرف‌حساب (party subledger).
 *
 * هر خط دفتر ورودی که به یک طرف حساب اشاره می‌کند، یک ورودی در این زیرمجموعه
 * دارد. موجودی حساب دریافتنی/پرداختنی طرف‌حساب از این ورودی‌ها محاسبه
 * می‌شود (هیچ عدد ذخیره‌شده‌ای وجود ندارد).
 */

import { parseAmountRial } from './amount.js';
import { FinancialError } from './errors.js';

/** یک ورودی زیرمجموعهٔ طرف‌حساب. */
export interface PartyLedgerEntry {
  id: string;
  organizationId: string;
  partyId: string;
  journalEntryId: string;
  direction: 'debit' | 'credit';
  amountRial: string;
  description: string;
  postedAt: string;
}

/** ساخت یک ورودی زیرمجموعهٔ طرف‌حساب. */
export function createPartyLedgerEntry(
  input: Omit<PartyLedgerEntry, 'id'> & { id?: string },
): PartyLedgerEntry {
  const amount = parseAmountRial(input.amountRial);
  if (amount <= 0n) {
    throw new FinancialError('AMOUNT_MUST_BE_POSITIVE', 'مبلغ ورودی زیرمجموعه باید عدد صحیح مثبت باشد.');
  }
  return {
    id: input.id ?? crypto.randomUUID(),
    organizationId: input.organizationId,
    partyId: input.partyId,
    journalEntryId: input.journalEntryId,
    direction: input.direction,
    amountRial: input.amountRial,
    description: input.description,
    postedAt: input.postedAt,
  };
}

/**
 * محاسبه موجودی خالص طرف‌حساب از زیرمجموعه.
 *
 * قرارداد: debit = افزایش حساب دریافتنی (مبلغی که طرف باید بپردازد)،
 * credit = کاهش. موجودی خالص مثبت یعنی طرف‌حساب بدهکار است.
 */
export function computePartyBalance(entries: readonly PartyLedgerEntry[]): string {
  let balance = 0n;
  for (const entry of entries) {
    const amount = parseAmountRial(entry.amountRial);
    balance += entry.direction === 'debit' ? amount : -amount;
  }
  return balance.toString();
}

/** فیلتر ورودی‌های یک طرف‌حساب مشخص از فهرست. */
export function filterPartyLedgerEntries(
  entries: readonly PartyLedgerEntry[],
  partyId: string,
): PartyLedgerEntry[] {
  return entries.filter((entry) => entry.partyId === partyId);
}
