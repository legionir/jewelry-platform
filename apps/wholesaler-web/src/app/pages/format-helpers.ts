import { formatDateJalali, formatRial, toPersianDigits } from '@jip/formatting';

/** تبدیل عدد/رشته به ارقام فارسی. */
export function digits(value: number | string): string {
  return toPersianDigits(String(value));
}

/** نمایش مقدار عددی با حداکثر سه رقم اعشار و ارقام فارسی. */
export function formatQty(raw: string | number): string {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return toPersianDigits(String(raw));
  return toPersianDigits(String(Math.round(n * 1000) / 1000));
}

/** قالب‌بندی ریالی امن با fallback. */
export function money(raw: string | number | null | undefined): string {
  if (raw === undefined || raw === null) return '—';
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return typeof raw === 'string' && raw.length > 0 ? raw : '—';
  try {
    return formatRial(n);
  } catch {
    return toPersianDigits(String(raw));
  }
}

/** تاریخ شمسی امن با fallback. */
export function dateLabel(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw.length === 0) return '—';
  try {
    return formatDateJalali(raw);
  } catch {
    return raw;
  }
}

export interface PricedLine {
  quantity: string;
  unitPriceRial?: string | undefined;
  totalRial?: string | undefined;
}

/** جمع ریالی یک قلم (ترجیح totalRial در صورت وجود). */
export function lineTotal(line: PricedLine): number {
  if (line.totalRial !== undefined && line.totalRial.length > 0) {
    const t = Number(line.totalRial);
    if (Number.isFinite(t)) return t;
  }
  const q = Number(line.quantity);
  const u = Number(line.unitPriceRial ?? 0);
  if (!Number.isFinite(q) || !Number.isFinite(u)) return NaN;
  return q * u;
}

/** برچسب جمع اقلام یا «—» وقتی مقدار معتبری نیست. */
export function sumLinesLabel(lines: readonly PricedLine[]): string {
  if (lines.length === 0) return '—';
  let total = 0;
  let has = false;
  for (const l of lines) {
    const t = lineTotal(l);
    if (Number.isFinite(t)) {
      total += t;
      has = true;
    }
  }
  return has ? money(total) : '—';
}