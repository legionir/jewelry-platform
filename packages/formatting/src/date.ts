/**
 * قالب‌بندی تاریخ با locale fa-IR.
 * تقویم میلادی (پیش‌فرض) و تقویم شمسی (persian) از طریق Intl.DateTimeFormat بومی Node.
 */

export const FA_LOCALE = 'fa-IR';

/** JIP business timezone (single source of truth for display; storage stays UTC). */
export const JIP_TIME_ZONE = 'Asia/Tehran';

function toDate(input: Date | string): Date {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    throw new RangeError(`تاریخ نامعتبر: ${String(input)}`);
  }
  return d;
}

/** تاریخ میلادی به صورت روز/ماه/سال فارسی. */
export function formatDate(input: Date | string, opts?: Intl.DateTimeFormatOptions): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat(FA_LOCALE, {
    timeZone: JIP_TIME_ZONE,
    ...opts,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).format(d);
}

/** تاریخ و زمان میلادی. */
export function formatDateTime(input: Date | string, opts?: Intl.DateTimeFormatOptions): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat(FA_LOCALE, {
    timeZone: JIP_TIME_ZONE,
    ...opts,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).format(d);
}

/** تاریخ شمسی (تقویم persian) با ارقام فارسی. */
export function formatDateJalali(input: Date | string, opts?: Intl.DateTimeFormatOptions): string {
  const d = toDate(input);
  return new Intl.DateTimeFormat(FA_LOCALE, {
    timeZone: JIP_TIME_ZONE,
    ...opts,
    calendar: 'persian',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).format(d);
}

/** زمان نسبی به فارسی (مثل «۳ روز قبل»). */
export function formatRelative(input: Date | string, base?: Date | string): string {
  const d = toDate(input);
  const b = base ? toDate(base) : new Date();
  const seconds = (d.getTime() - b.getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(FA_LOCALE, { numeric: 'auto' });
  if (Math.abs(seconds) < 60) return rtf.format(Math.round(seconds), 'second');
  const minutes = seconds / 60;
  if (Math.abs(minutes) < 60) return rtf.format(Math.round(minutes), 'minute');
  const hours = minutes / 60;
  if (Math.abs(hours) < 24) return rtf.format(Math.round(hours), 'hour');
  const days = hours / 24;
  if (Math.abs(days) < 30) return rtf.format(Math.round(days), 'day');
  return rtf.format(Math.round(days / 30), 'month');
}
