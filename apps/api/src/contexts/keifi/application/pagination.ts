/**
 * Keifi context — صفحه‌بندی فهرست‌ها.
 *
 * limit پیش‌فرض ۵۰ و سقف ۲۰۰؛ offset نامنفی. خروجی همیشه `{ items, total }`
 * است تا کلاینت بتواند صفحه‌بندی را بدون دریافت کل ردیف‌ها نشان دهد.
 */

import type { KeifiListOptions, KeifiPage } from './ports.js';

export const DEFAULT_KEIFI_PAGE_LIMIT = 50;
export const MAX_KEIFI_PAGE_LIMIT = 200;

/** نرمال‌سازی محدودهٔ صفحه. */
export function normalizeKeifiPage(options?: KeifiListOptions): { limit: number; offset: number } {
  const rawLimit = options?.limit ?? DEFAULT_KEIFI_PAGE_LIMIT;
  const rawOffset = options?.offset ?? 0;
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : DEFAULT_KEIFI_PAGE_LIMIT, 1), MAX_KEIFI_PAGE_LIMIT);
  const offset = Math.max(Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : 0, 0);
  return { limit, offset };
}

/** برش یک آرایهٔ کامل (پیاده‌سازی in-memory). */
export function paginateKeifi<T>(items: readonly T[], options?: KeifiListOptions): KeifiPage<T> {
  const { limit, offset } = normalizeKeifiPage(options);
  return { items: items.slice(offset, offset + limit), total: items.length };
}
