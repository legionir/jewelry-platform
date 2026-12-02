/**
 * قالب‌بندی عیار طلا.
 * fineness: عدد صحیح بر مبنای ۱۰۰۰ (مثل ۷۵۰).
 * karat: عیار ۲۴ قسمتی (مثل ۱۸).
 */

import { formatNumber } from './number.ts';

export const FA_LOCALE = 'fa-IR';

const FINENESS_LABEL = '/۱۰۰۰';
const KARAT_LABEL = 'عیار';

/** قالب‌بندی عیار بر مبنای ۱۰۰۰ (مثل «۷۵۰/۱۰۰۰»). */
export function formatFineness(fineness: number, opts?: Intl.NumberFormatOptions): string {
  if (!Number.isFinite(fineness) || fineness < 0 || fineness > 1000) {
    throw new RangeError(`عیار نامعتبر (باید ۰ تا ۱۰۰۰ باشد): ${String(fineness)}`);
  }
  const formatted = formatNumber(Math.round(fineness), opts);
  return `${formatted}${FINENESS_LABEL}`;
}

/** تبدیل fineness (بر مبنای ۱۰۰۰) به عیار ۲۴ قسمتی و قالب‌بندی (مثل «۱۸ عیار»). */
export function formatKarat(fineness: number, opts?: Intl.NumberFormatOptions): string {
  if (!Number.isFinite(fineness) || fineness < 0 || fineness > 1000) {
    throw new RangeError(`عیار نامعتبر (باید ۰ تا ۱۰۰۰ باشد): ${String(fineness)}`);
  }
  const karat = (fineness / 1000) * 24;
  const formatted = formatNumber(karat, { ...opts, minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${formatted} ${KARAT_LABEL}`;
}
