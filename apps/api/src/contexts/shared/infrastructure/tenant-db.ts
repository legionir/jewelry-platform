/**
 * اجرای پرس‌وجوی Kysely با context سازمانی مؤثر.
 *
 * ترتیب انتخاب سازمان: مقدار صریح (اگر داده شود) ← context درخواست
 * (AsyncLocalStorage که plugin `tenant-context` از هدر `x-organization-id`
 * پر می‌کند). اگر هیچ‌کدام نبود، پرس‌وجو بدون transaction اجرا می‌شود؛ چون RLS
 * fail-closed است، فقط نقش‌های دارای bypass (مثل superuser در تست) ردیفی
 * می‌بینند. پس برای نقش اپلیکیشن در پروداکشن همیشه باید هدر/سازمان داده شود.
 */

import type { JipDb } from '@jip/database';
import { getTenantContext, withTenant } from '@jip/database';

export async function withEffectiveTenant<T>(
  db: JipDb,
  explicitOrganizationId: string | null | undefined,
  fn: (executor: JipDb) => Promise<T>,
): Promise<T> {
  const organizationId =
    explicitOrganizationId !== null && explicitOrganizationId !== undefined && explicitOrganizationId.length > 0
      ? explicitOrganizationId
      : getTenantContext();
  if (organizationId !== null && organizationId.length > 0) {
    return withTenant(db, organizationId, (trx) => fn(trx));
  }
  return fn(db);
}
