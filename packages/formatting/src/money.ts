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

/** جفت نمایشی ریال/تومان برای یک مبلغ ریالی. */
export interface MoneyDisplayPair {
  rial: string;
  toman: string;
}

/** گزینه‌های نمایش برای formatMoneyWithUnit. */
export interface MoneyUnitOptions {
  unit?: 'rial' | 'toman';
  decimals?: number;
  locale?: string;
}

/**
 * قالب‌بندی مبلغ ریالی با برچسب واحد مشخص.
 *
 * تبدیل ۱۰ ریال = ۱ تومان فقط برای نمایش انجام می‌شود و هیچ گردش
 * (rounding) روی بخش اعشاری انجام نمی‌گیرد؛ مقدار ذخیره‌شده دست‌نخورده می‌ماند.
 */
export function formatMoneyWithUnit(
  amountRial: string | number,
  options: MoneyUnitOptions = {},
): string {
  const unit = options.unit ?? 'rial';
  const defaultDecimals = unit === 'toman' ? 2 : 0;
  const requested = options.decimals ?? defaultDecimals;
  const decimals = Math.min(10, Math.max(0, Math.trunc(requested)));
  const locale = options.locale ?? FA_LOCALE;
  const n = toRialInt(amountRial);
  const negative = n < 0;
  const abs = negative ? -n : n;
  const whole = unit === 'toman' ? abs / 10n : abs;
  const fractionDigit = unit === 'toman' ? abs % 10n : 0n;
  const wholeText = new Intl.NumberFormat(locale, { useGrouping: true }).format(Number(whole));
  const fractionText = decimals > 0 ? `.${fractionDigit.toString().padEnd(decimals, '0')}` : '';
  const label = unit === 'toman' ? TOMAN_LABEL : RIAL_LABEL;
  return `${negative ? '−' : ''}${wholeText}${fractionText} ${label}`;
}

/**
 * معادل نمایشی هر دو واحد برای یک مبلغ ریالی.
 *
 * تبدیل ۱۰ ریال = ۱ تومان فقط در این نمایش انجام می‌شود؛
 * مقدار اصلی (ریال) هرگز تغییر نمی‌کند و برای ذخیره‌سازی استفاده نمی‌شود.
 */
export function formatMoneyPair(amount: string | number): MoneyDisplayPair {
  return { rial: formatRial(amount), toman: formatToman(amount) };
}

/** تبدیل عدد صحیح ریال به تومان (عدد صحیح، بدون برچسب). */
export function rialToToman(amount: string | number): bigint {
  const n = toRialInt(amount);
  return n < 0 ? -(-n / 10n) : n / 10n;
}
