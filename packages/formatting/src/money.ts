/**
 * قالب‌بندی پول (ریال/تومان) با locale فارسی.
 * ورودی integer ریال (BIGINT به‌صورت string یا number).
 * جداکننده هزارگان فارسی و ارقام فارسی.
 */

import { formatNumber, toEnglishDigits } from './number.ts';

export const FA_LOCALE = 'fa-IR';

const RIAL_LABEL = 'ریال';
const TOMAN_LABEL = 'تومان';

/** مقدار ریالی را به عدد صحیح تبدیل می‌کند (پذیرش string یا number). */
export function toRialInt(amount: string | number): bigint {
  const s = typeof amount === 'string' ? amount.trim() : String(amount);
  const ascii = toEnglishDigits(s).replace(/,/g, '').replace(/[^0-9-+]/g, '');
  if (!/^[+-]?\d+$/.test(ascii)) {
    throw new RangeError(`مبلغ ریالی نامعتبر: ${String(amount)}`);
  }
  return BigInt(ascii);
}

/** قالب‌بندی مبلغ ریال با جداکننده هزارگان فارسی و برچسب ریال. */
export function formatRial(amount: string | number, opts?: Intl.NumberFormatOptions): string {
  const n = toRialInt(amount);
  const abs = n < 0 ? -n : n;
  const formatted = formatNumber(Number(abs), opts);
  const sign = n < 0 ? '−' : '';
  return `${sign}${formatted} ${RIAL_LABEL}`;
}

/** قالب‌بندی تومان (تقسیم بر ۱۰) با برچسب تومان. */
export function formatToman(amount: string | number, opts?: Intl.NumberFormatOptions): string {
  const n = toRialInt(amount);
  const toman = n < 0 ? -(-n / 10n) : n / 10n;
  const abs = toman < 0 ? -toman : toman;
  const formatted = formatNumber(Number(abs), opts);
  const sign = toman < 0 ? '−' : '';
  return `${sign}${formatted} ${TOMAN_LABEL}`;
}

/** قالب‌بندی مبلغ با واحد مشخص (rial | toman). */
export function formatMoney(amount: string | number, unit: 'rial' | 'toman' = 'rial', opts?: Intl.NumberFormatOptions): string {
  return unit === 'toman' ? formatToman(amount, opts) : formatRial(amount, opts);
}

/** تبدیل عدد صحیح ریال به تومان (عدد صحیح، بدون برچسب). */
export function rialToToman(amount: string | number): bigint {
  const n = toRialInt(amount);
  return n < 0 ? -(-n / 10n) : n / 10n;
}
