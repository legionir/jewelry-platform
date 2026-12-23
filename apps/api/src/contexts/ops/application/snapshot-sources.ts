/**
 * Ops context — adapterهای SnapshotSource روی repositoryهای in-memory سایر
 * contextها.
 *
 * هر منبع داده یک context را پوشش می‌دهد و serialize/restore را از طریق
 * accessorهای عمومی (برای تست) انجام می‌دهد. برای دسترسی به state درونی از
 * متدهای عمومی repository استفاده می‌کنیم؛ در صورت نیاز accessorهای «فقط
 * تست/عملیات» با @internal علامت‌گذاری شده‌اند.
 */

import type { SnapshotSource } from './ports.js';

/** شکل عمومی repositoryهای in-memory مبتنی بر Map (دارای متد snapshotData). */
interface MapBasedRepository {
  /** برون‌دهی داده برای snapshot (فقط عملیات/تست). */
  snapshotData(): unknown[];
  /** بازگرداندن داده از خروجی snapshotData (فقط عملیات/تست). */
  restoreData(items: unknown[]): void;
}

/** آیا شیء شکل MapBasedRepository دارد؟ */
function isMapBased(value: unknown): value is MapBasedRepository {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as MapBasedRepository).snapshotData === 'function' &&
    typeof (value as MapBasedRepository).restoreData === 'function'
  );
}

/**
 * ساخت SnapshotSource از هر شیء conform.
 * اگر منبع متدهای snapshotData/restoreData را پیاده نکرده باشد، خطا می‌دهد
 * تا بکاپ ناقص تولید نشود.
 */
export function createSnapshotSource(
  name: string,
  repository: unknown,
): SnapshotSource {
  if (!isMapBased(repository)) {
    throw new Error(
      `repository ${name} پروتکل snapshot/restore را پیاده نکرده است.`,
    );
  }
  return {
    name,
    serialize: () => repository.snapshotData(),
    restore: (data) => repository.restoreData(data as unknown[]),
    size: () => (repository.snapshotData() as unknown[]).length,
  };
}

/**
 * نسخه اختیاری: اگر repository پروتکل snapshot/restore را نداشته باشد (مثلاً
 * پیاده‌سازی Kysely روی PostgreSQL)، به‌جای خطا null برمی‌گرداند تا routeهای
 * عملیاتی روی repositoryهای پایگاه‌داده هم سوار شوند. داده این منابع در
 * snapshot درون‌حافظه ops نمی‌آید چون منبع حقیقتشان خودِ پایگاه‌داده است.
 */
export function createOptionalSnapshotSource(
  name: string,
  repository: unknown,
): SnapshotSource | null {
  return isMapBased(repository) ? createSnapshotSource(name, repository) : null;
}
