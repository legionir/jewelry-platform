/**
 * Production context — کمک‌تابع‌های مقدار اعشاری.
 *
 * مقدارها (وزن، تعداد، نرخ ضایعات) هرگز float نیستند: به‌صورت رشتهٔ اعشاری
 * با حداکثر ۶ رقم اعشار ذخیره می‌شوند و محاسبات با bigint در مقیاس ۱e6 انجام
 * می‌شود تا خطای گردکردن ایجاد نشود.
 */

import { InvalidDecimalError, ProductionError } from './errors.js';

/** الگوی مقدار اعشاری غیرمنفی: بدون صفر پیشرو، حداکثر ۶ رقم اعشار. */
const DECIMAL_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

/** مقیاس ذخیره‌سازی (۶ رقم اعشار). */
export const DECIMAL_SCALE = 1_000_000n;

/** تبدیل رشتهٔ اعشاری به bigint مقیاس‌شده. */
export function parseDecimal(value: string, field: string): bigint {
  if (typeof value !== 'string' || !DECIMAL_PATTERN.test(value)) {
    throw new InvalidDecimalError(field, String(value));
  }
  const [whole, fraction = ''] = value.split('.');
  const padded = `${fraction}000000`.slice(0, 6);
  return BigInt(whole ?? '0') * DECIMAL_SCALE + BigInt(padded);
}

/** تبدیل bigint مقیاس‌شده به رشتهٔ اعشاری نرمال‌شده. */
export function formatDecimal(scaled: bigint): string {
  const negative = scaled < 0n;
  const absolute = negative ? -scaled : scaled;
  const whole = absolute / DECIMAL_SCALE;
  const fraction = (absolute % DECIMAL_SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  const sign = negative ? '-' : '';
  return fraction.length === 0 ? `${sign}${whole}` : `${sign}${whole}.${fraction}`;
}

/** اعتبارسنجی مقدار بزرگ‌تر از صفر و بازگرداندن شکل نرمال‌شده. */
export function assertPositiveDecimal(value: string, field: string): string {
  const scaled = parseDecimal(value, field);
  if (scaled <= 0n) {
    throw new ProductionError('INVALID_DECIMAL', `مقدار «${field}» باید بزرگ‌تر از صفر باشد.`, 422);
  }
  return formatDecimal(scaled);
}

/** اعتبارسنجی مقدار بزرگ‌تر یا مساوی صفر. */
export function assertNonNegativeDecimal(value: string, field: string): string {
  return formatDecimal(parseDecimal(value, field));
}

/** اعتبارسنجی نرخ در بازهٔ [0, 1) — مثلاً نرخ ضایعات. */
export function assertRateInUnitInterval(value: string, field: string): string {
  const scaled = parseDecimal(value, field);
  if (scaled >= DECIMAL_SCALE) {
    throw new ProductionError(
      'INVALID_DECIMAL',
      `نرخ «${field}» باید کوچک‌تر از ۱ باشد (مقدار: ${value}).`,
      422,
    );
  }
  return formatDecimal(scaled);
}

/** ضرب مقدار اعشاری در یک عدد صحیح و بازگرداندن نتیجهٔ مقیاس‌شده. */
export function multiplyDecimal(value: string, factor: number, field: string): bigint {
  if (!Number.isInteger(factor) || factor < 0) {
    throw new ProductionError('INVALID_DECIMAL', `ضریب «${field}» نامعتبر است: ${factor}`, 422);
  }
  return parseDecimal(value, field) * BigInt(factor);
}
