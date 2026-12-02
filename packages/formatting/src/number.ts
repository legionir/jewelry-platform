/**
 * قالب‌بندی اعداد با locale فارسی (fa-IR).
 * ارقام فارسی، جداکننده هزارگان، و تبدیل به ASCII برای copy/paste.
 */

export const FA_LOCALE = 'fa-IR';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const ASCII_DIGITS = '0123456789';

/** عدد با ارقام فارسی و جداکننده هزارگان (tabular numerals). */
export function formatNumber(value: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(FA_LOCALE, {
    useGrouping: true,
    ...opts,
  }).format(value);
}

/** درصد با ارقام فارسی. */
export function formatPercent(value: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(FA_LOCALE, {
    style: 'percent',
    useGrouping: true,
    ...opts,
  }).format(value);
}

/** تبدیل ارقام فارسی/عربی/ASCII به ارقام ASCII (برای copy/paste و پارس). */
export function toEnglishDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const i = FA_DIGITS.indexOf(ch);
    if (i >= 0) { out += ASCII_DIGITS[i]; continue; }
    const j = AR_DIGITS.indexOf(ch);
    if (j >= 0) { out += ASCII_DIGITS[j]; continue; }
    out += ch;
  }
  return out;
}

/** تبدیل ارقام ASCII به ارقام فارسی (سایر کاراکترها دست‌نخورده). */
export function toPersianDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const i = ASCII_DIGITS.indexOf(ch);
    out += i >= 0 ? FA_DIGITS[i] : ch;
  }
  return out;
}
