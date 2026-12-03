/*
 * نوع صفحه‌بندی و کمک‌کننده ساخت صفحه از آرایه.
 */

export interface Page<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

/**
 * ساخت یک صفحه از لیست آیتم‌ها.
 * شماره صفحه و اندازه صفحه از ۱ شروع می‌شوند.
 * شماره صفحه خارج از محدوده به مرز نزدیک‌ترین معتبر بازمی‌گردد.
 */
export function paginate<T>(items: readonly T[], page: number, pageSize: number): Page<T> {
  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const safePage = totalPages === 0 ? 1 : Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);

  return {
    items: pageItems,
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}
