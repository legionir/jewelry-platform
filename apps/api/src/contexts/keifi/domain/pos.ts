/**
 * Keifi context — entity تراکنش POS (فروش/مرجوعی/تبدیل).
 *
 * محاسبات پولی با decimal دقیق (رشته) انجام می‌شود و نرخ در لحظه فروش به‌صورت
 * snapshot ذخیره می‌گردد؛ هر تراکنش به سند اصلی (معامله تأییدشده) reference
 * دارد و تغییر موجودی فقط با سند تأییدشده مجاز است.
 */

/** انواع تراکنش POS. */
export const PosTransactionType = {
  Sale: 'sale',
  Return: 'return',
  Conversion: 'conversion',
} as const;

export type PosTransactionType = (typeof PosTransactionType)[keyof typeof PosTransactionType];

/** entity تراکنش POS. */
export interface PosTransaction {
  readonly id: string;
  readonly organizationId: string;
  readonly type: PosTransactionType;
  /** مبلغ کل به رشته decimal دقیق. */
  readonly totalAmount: string;
  /** snapshot نرخ در لحظه تراکنش (decimal دقیق). */
  readonly rateSnapshot: string;
  /** ارجاع به سند اصلی (معامله تأییدشده). */
  readonly referenceDocumentId: string | null;
  readonly items: readonly PosItem[];
  readonly createdByUserId: string;
  readonly createdAt: Date;
}

/** قلم تراکنش POS. */
export interface PosItem {
  readonly skuId: string;
  readonly weightG: string;
  readonly fineness: number;
  readonly quantity: number;
  readonly unitAmount: string;
}

/** داده لازم برای ساخت تراکنش POS جدید. */
export interface CreatePosTransactionInput {
  readonly id: string;
  readonly organizationId: string;
  readonly type: PosTransactionType;
  readonly totalAmount: string;
  readonly rateSnapshot: string;
  readonly referenceDocumentId?: string | null;
  readonly items: readonly PosItem[];
  readonly createdByUserId: string;
  readonly createdAt?: Date;
}

/** اعتبارسنجی مبلغ decimal دقیق (رشته با حداکثر 2 رقم اعشار). */
export function isValidMoney(value: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(value);
}

/** اعتبارسنجی نرخ snapshot (decimal دقیق مثبت). */
export function isValidRate(value: string): boolean {
  return /^\d+(\.\d{1,4})?$/.test(value) && Number(value) > 0;
}

/** ساخت تراکنش POS جدید (بدون side-effect). */
export function createPosTransaction(input: CreatePosTransactionInput): PosTransaction {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId,
    type: input.type,
    totalAmount: input.totalAmount,
    rateSnapshot: input.rateSnapshot,
    referenceDocumentId: input.referenceDocumentId ?? null,
    items: input.items,
    createdByUserId: input.createdByUserId,
    createdAt: now,
  };
}

/** ضرب مبلغ decimal دقیق در تعداد صحیح (بدون float). */
export function multiplyMoney(amount: string, quantity: number): string {
  const [intPart, fracPart = ''] = amount.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  const cents = (BigInt(intPart) * 100n + BigInt(frac)) * BigInt(quantity);
  const whole = cents / 100n;
  const rem = cents % 100n;
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}

/**
 * جمع مبالغ اقلام با decimal دقیق (بدون float).
 *
 * ورودی‌ها رشته decimal هستند و خروجی رشته با حداکثر 2 رقم اعشار است.
 */
export function sumMoney(values: readonly string[]): string {
  let cents = 0n;
  for (const value of values) {
    const [intPart, fracPart = ''] = value.split('.');
    const frac = (fracPart + '00').slice(0, 2);
    cents += BigInt(intPart) * 100n + BigInt(frac);
  }
  const whole = cents / 100n;
  const rem = cents % 100n;
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}
