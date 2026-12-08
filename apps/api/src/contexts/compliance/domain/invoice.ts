/**
 * Compliance context — entity «صورتحساب» با اجزای decimal دقیق.
 *
 * اجزای صورتحساب: وزن/عیار/نرخ/اجرت/مالیات. همه مبالغ رشته decimal مثبت با
 * حداکثر 2 رقم اعشار و وزن‌ها با حداکثر 4 رقم اعشار هستند (هماهنگ با الگوی
 * contextهای keifi/production). نرخ در لحظهٔ ساخت به‌صورت snapshot ذخیره
 * می‌شود و انتشار صورتحساب شماره‌گذاری idempotent دارد.
 */

/** وضعیت صورتحساب. */
export const InvoiceStatus = {
  Draft: 'draft',
  Issued: 'issued',
} as const;

export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

/** قلم صورتحساب. */
export interface InvoiceItem {
  readonly skuId: string;
  /** وزن به رشته decimal (حداکثر 4 رقم اعشار). */
  readonly weightG: string;
  /** عیار (integer 1..1000). */
  readonly fineness: number;
  /** نرخ هر گرم در لحظهٔ ساخت (snapshot، decimal دقیق). */
  readonly rateSnapshot: string;
  /** اجرت ساخت (decimal دقیق). */
  readonly wageAmount: string;
  /** مالیات (decimal دقیق). */
  readonly taxAmount: string;
  /** مبلغ کل قلم (decimal دقیق). */
  readonly lineTotal: string;
}

/** entity صورتحساب. */
export interface Invoice {
  readonly id: string;
  readonly organizationId: string;
  /** شماره صورتحساب (پس از انتشار، idempotent). */
  readonly invoiceNumber: string | null;
  readonly status: InvoiceStatus;
  readonly items: readonly InvoiceItem[];
  /** جمع اجزا: مبلغ کالا + اجرت + مالیات (decimal دقیق). */
  readonly totalAmount: string;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly issuedAt: Date | null;
}

/** داده ساخت صورتحساب جدید. */
export interface CreateInvoiceInput {
  readonly id: string;
  readonly organizationId: string;
  readonly items: readonly InvoiceItem[];
  readonly createdByUserId: string;
  readonly createdAt?: Date;
}

/** اعتبارسنجی مبلغ decimal دقیق مثبت (حداکثر 2 رقم اعشار). */
export function isValidMoney(value: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(value);
}

/** اعتبارسنجی وزن decimal مثبت (حداکثر 4 رقم اعشار). */
export function isValidWeight(value: string): boolean {
  return /^\d+(\.\d{1,4})?$/.test(value);
}

/** اعتبارسنجی نرخ snapshot (decimal دقیق مثبت). */
export function isValidRate(value: string): boolean {
  return /^\d+(\.\d{1,4})?$/.test(value) && Number(value) > 0;
}

/** اعتبارسنجی قلم صورتحساب. */
export function validateInvoiceItem(item: InvoiceItem): void {
  if (!isValidWeight(item.weightG)) {
    throw new Error(`INVALID_WEIGHT:${item.weightG}`);
  }
  if (!Number.isInteger(item.fineness) || item.fineness < 1 || item.fineness > 1000) {
    throw new Error(`INVALID_FINENESS:${item.fineness}`);
  }
  if (!isValidRate(item.rateSnapshot)) {
    throw new Error(`INVALID_RATE:${item.rateSnapshot}`);
  }
  if (!isValidMoney(item.wageAmount) || !isValidMoney(item.taxAmount)) {
    throw new Error(`INVALID_MONEY:${item.wageAmount}/${item.taxAmount}`);
  }
  if (!isValidMoney(item.lineTotal)) {
    throw new Error(`INVALID_MONEY:${item.lineTotal}`);
  }
}

/** ساخت صورتحساب draft جدید (بدون side-effect). */
export function createInvoice(input: CreateInvoiceInput): Invoice {
  return {
    id: input.id,
    organizationId: input.organizationId,
    invoiceNumber: null,
    status: InvoiceStatus.Draft,
    items: input.items,
    totalAmount: '0.00',
    createdByUserId: input.createdByUserId,
    createdAt: input.createdAt ?? new Date(),
    issuedAt: null,
  };
}

/**
 * جمع مبالغ با decimal دقیق (بدون float) — خروجی با 2 رقم اعشار.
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

/** انتشار صورتحساب با شماره (نسخه immutable جدید برمی‌گردد). */
export function issueInvoice(
  invoice: Invoice,
  invoiceNumber: string,
  issuedAt: Date,
): Invoice {
  return {
    ...invoice,
    invoiceNumber,
    status: InvoiceStatus.Issued,
    issuedAt,
  };
}
