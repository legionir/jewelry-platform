/**
 * Financial Accounting context — رسید و پرداخت (receipt/payment) و چک.
 *
 * هر رسید/پرداخت یک دفتر ورودی دوطرفه متناظر می‌سازد.
 * چک‌ها وضعیت pending/cleared/bounced دارند.
 */

import { parseAmountRial } from './amount.js';
import { FinancialError, ChequeStatusError } from './errors.js';

/** روش پرداخت/دریافت. */
export type PaymentMethod = 'cash' | 'bank' | 'cheque';

/** وضعیت چک. */
export type ChequeStatus = 'pending' | 'cleared' | 'bounced';

/** رسید (دریافت پول). */
export interface Receipt {
  id: string;
  organizationId: string;
  partyId: string;
  type: 'receipt';
  amountRial: string;
  method: PaymentMethod;
  chequeNumber: string | null;
  chequeDueDate: string | null;
  chequeStatus: ChequeStatus | null;
  journalEntryId: string;
  postedAt: string;
  createdAt: string;
}

/** پرداخت (پرداخت پول). */
export interface Payment {
  id: string;
  organizationId: string;
  partyId: string;
  type: 'payment';
  amountRial: string;
  method: PaymentMethod;
  chequeNumber: string | null;
  chequeDueDate: string | null;
  chequeStatus: ChequeStatus | null;
  journalEntryId: string;
  postedAt: string;
  createdAt: string;
}

/** ورودی مشترک ساخت رسید/پرداخت. */
export interface CreateTransactionInput {
  id: string;
  organizationId: string;
  partyId: string;
  amountRial: string;
  method: PaymentMethod;
  chequeNumber?: string | null;
  chequeDueDate?: string | null;
  journalEntryId: string;
}
/** اعتبارسنجی مبلغ مثبت. */
function assertAmount(amountRial: string): void {
  if (parseAmountRial(amountRial) <= 0n) {
    throw new FinancialError('AMOUNT_MUST_BE_POSITIVE', 'مبلغ تراکنش باید عدد صحیح مثبت باشد.');
  }
}

/** اعتبارسنجی روش. */
function assertMethod(method: PaymentMethod): void {
  if (method !== 'cash' && method !== 'bank' && method !== 'cheque') {
    throw new FinancialError('INVALID_PAYMENT_METHOD', 'روش تراکنش نامعتبر است.');
  }
}

/** وضعیت چک فقط برای روش چک معنا دارد. */
function chequeFields(method: PaymentMethod, number?: string | null, dueDate?: string | null): {
  chequeNumber: string | null;
  chequeDueDate: string | null;
  chequeStatus: ChequeStatus | null;
} {
  if (method !== 'cheque') {
    return { chequeNumber: null, chequeDueDate: null, chequeStatus: null };
  }
  if (typeof number !== 'string' || number.trim().length === 0) {
    throw new FinancialError('INVALID_CHEQUE_NUMBER', 'برای روش چک، شمارهٔ چک الزامی است.');
  }
  return { chequeNumber: number.trim(), chequeDueDate: dueDate ?? null, chequeStatus: 'pending' };
}

/** ساخت رسید (دریافت). */
export function createReceipt(input: CreateTransactionInput): Receipt {
  assertAmount(input.amountRial);
  assertMethod(input.method);
  const now = new Date().toISOString();
  return {
    id: input.id,
    organizationId: input.organizationId,
    partyId: input.partyId,
    type: 'receipt',
    amountRial: input.amountRial,
    method: input.method,
    ...chequeFields(input.method, input.chequeNumber, input.chequeDueDate),
    journalEntryId: input.journalEntryId,
    postedAt: now,
    createdAt: now,
  };
}

/** ساخت پرداخت. */
export function createPayment(input: CreateTransactionInput): Payment {
  assertAmount(input.amountRial);
  assertMethod(input.method);
  const now = new Date().toISOString();
  return {
    id: input.id,
    organizationId: input.organizationId,
    partyId: input.partyId,
    type: 'payment',
    amountRial: input.amountRial,
    method: input.method,
    ...chequeFields(input.method, input.chequeNumber, input.chequeDueDate),
    journalEntryId: input.journalEntryId,
    postedAt: now,
    createdAt: now,
  };
}

/** انتقال وضعیت چک؛ فقط pending → cleared | bounced مجاز است. */
export function updateChequeStatus(
  current: ChequeStatus | null,
  next: ChequeStatus,
  chequeId: string,
): ChequeStatus {
  if (current === null) {
    throw new ChequeStatusError(chequeId, 'none', next);
  }
  if (current !== 'pending') {
    throw new ChequeStatusError(chequeId, current, next);
  }
  if (next !== 'cleared' && next !== 'bounced') {
    throw new ChequeStatusError(chequeId, current, next);
  }
  return next;
}