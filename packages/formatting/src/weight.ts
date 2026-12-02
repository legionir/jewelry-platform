/**
 * قالب‌بندی وزن (گرم و قیر) با locale فارسی.
 * وزن canonical گرم است؛ نمایش با دقت مشخص و ارقام فارسی.
 */

import { formatNumber } from './number.ts';

export const FA_LOCALE = 'fa-IR';

const GRAM_LABEL = 'گرم';
const CARAT_LABEL = 'قیر';

/** قالب‌بندی وزن گرم با دقت نمایش (پیش‌فرض ۳ رقم اعشار). */
export function formatWeight(grams: number, decimals: number = 3, opts?: Intl.NumberFormatOptions): string {
  if (!Number.isFinite(grams)) {
    throw new RangeError(`وزن نامعتبر: ${String(grams)}`);
  }
  const formatted = formatNumber(grams, { ...opts, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${formatted} ${GRAM_LABEL}`;
}

/** قالب‌بندی وزن به قیر (۱ قیر = ۰.۲ گرم). */
export function formatCarat(grams: number, decimals: number = 2, opts?: Intl.NumberFormatOptions): string {
  if (!Number.isFinite(grams)) {
    throw new RangeError(`وزن نامعتبر: ${String(grams)}`);
  }
  const carats = grams / 0.2;
  const formatted = formatNumber(carats, { ...opts, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${formatted} ${CARAT_LABEL}`;
}
