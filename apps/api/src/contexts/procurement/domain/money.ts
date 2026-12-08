/**
 * Procurement context — کمک‌تابع‌های مقدار پولی/اعشاری.
 *
 * مقادیر پولی (ریال) و تعداد/وزن هرگز float نیستند: به‌صورت رشتهٔ اعشاری با
 * حداکثر ۶ رقم اعشار ذخیره می‌شوند و محاسبات با bigint در مقیاس ۱e6 انجام
 * می‌شود تا خطای گردکردن ایجاد نشود. قیمت هر خط سند در لحظهٔ ساخت snapshot
 * می‌شود؛ تغییر قیمت master بعداً سندهای قبلی را تغییر نمی‌دهد.
 */

import { InvalidMoneyError } from './errors.js';

/** الگوی مقدار اعشاری غیرمنفی: بدون صفر پیشرو، حداکثر ۶ رقم اعشار. */
const MONEY_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

/** مقیاس ذخیره‌سازی (۶ رقم اعشار). */
export const MONEY_SCALE = 1_000_000n;

export function parseScaledMoney(value: string, field: string): bigint {
  if (typeof value !== 'string' || !MONEY_PATTERN.test(value)) {
    throw new InvalidMoneyError(field, String(value));
  }
  const [whole, fraction = ''] = value.split('.');
  const padded = `${fraction}000000`.slice(0, 6);
  return BigInt(whole ?? '0') * MONEY_SCALE + BigInt(padded);
}

export function formatScaledMoney(scaled: bigint): string {
  const whole = scaled / MONEY_SCALE;
  const fraction = (scaled % MONEY_SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction.length === 0 ? whole.toString() : `${whole}.${fraction}`;
}

/** اعتبارسنجی مقدار غیرمنفی و بازگرداندن شکل نرمال‌شده. */
export function assertNonNegativeMoney(value: string, field: string): string {
  return formatScaledMoney(parseScaledMoney(value, field));
}

/** اعتبارسنجی تعداد/مقدار بزرگ‌تر از صفر (برای خطوط سند). */
export function assertPositiveMoney(value: string, field: string): string {
  const scaled = parseScaledMoney(value, field);
  if (scaled <= 0n) {
    throw new InvalidMoneyError(field, String(value));
  }
  return formatScaledMoney(scaled);
}

/** ضرب دو مقدار اعشاری و بازگرداندن نتیجه به‌صورت رشتهٔ نرمال. */
export function multiplyMoney(quantity: string, unitPrice: string): string {
  const product = (parseScaledMoney(quantity, 'quantity') * parseScaledMoney(unitPrice, 'unitPriceRial')) / MONEY_SCALE;
  return formatScaledMoney(product);
}

/** جمع کردن فهرستی از مبلغ‌ها (ریال) و بازگرداندن String نرمال. */
export function sumMoney(values: readonly string[]): string {
  const total = values.reduce((acc, value) => acc + parseScaledMoney(value, 'totalRial'), 0n);
  return formatScaledMoney(total);
}

/** جمع دو مقدار پولی و بازگرداندن رشتهٔ نرمال. */
export function addMoney(a: string, b: string): string {
  return formatScaledMoney(parseScaledMoney(a, 'a') + parseScaledMoney(b, 'b'));
}

/** مقایسه دو مقدار پولی: ۱ اگر a>b، ۰ اگر برابر، -۱ اگر a<b. */
export function compareMoney(a: string, b: string): number {
  const diff = parseScaledMoney(a, 'a') - parseScaledMoney(b, 'b');
  return diff > 0n ? 1 : diff < 0n ? -1 : 0;
}
