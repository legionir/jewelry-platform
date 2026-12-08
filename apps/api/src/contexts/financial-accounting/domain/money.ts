/**
 * Financial Accounting context — لایهٔ واسط مبلغ.
 *
 * قرارداد غیرقابل مذاکره: مبلغ همیشه رشتهٔ عدد صحیح ریال است و محاسبه‌ها
 * از BigInt می‌گذرند؛ هیچ float در دامنه یا API استفاده نمی‌شود.
 * پیاده‌سازی اصلی در amount.ts است و این فایل نام‌های کوتاه را بازمی‌گرداند.
 */

import { parseAmountRial } from './amount.js';

export { isPositiveAmountRial, parseAmountRial } from './amount.js';

/** تبدیل رشتهٔ عدد صحیح ریال به BigInt. */
export function parseRial(value: string): bigint {
  return parseAmountRial(value);
}

/** بررسی اعتبار مبلغ بدون نگه‌داشتن نتیجه. */
export function assertRial(value: string): void {
  parseAmountRial(value);
}

/** آیا مبلغ صفر است؟ */
export function isZeroRial(value: string): boolean {
  return parseAmountRial(value) === 0n;
}

/** جمع دو مبلغ به‌صورت رشتهٔ عدد صحیح. */
