/**
 * اجرای پرس‌وجوی Kysely با context سازمانی مؤثر.
 *
 * ترتیب انتخاب سازمان: مقدار صریح (اگر داده شود) ← context درخواست
 * (AsyncLocalStorage که plugin `tenant-context` از هدر `x-organization-id`
 * پر می‌کند). اگر هیچ‌کدام نبود، پرس‌وجو بدون transaction اجرا می‌شود؛ چون RLS
 * fail-closed است، فقط نقش‌های دارای bypass (مثل superuser در تست) ردیفی
 * می‌بینند. پس برای نقش اپلیکیشن در پروداکشن همیشه باید هدر/سازمان داده شود.
 */

import { sql } from 'kysely';
import type { JipDb } from '@jip/database';
import { getTenantContext, withTenant } from '@jip/database';

/**
 * اجرای read با «دامنهٔ کاربر خودِ نشست»: `app.current_user_id` را به‌صورت
 * محلی در تراکنش تنظیم می‌کند تا سیاست `membership_self_read` فقط عضویت‌های
 * همان کاربر را برگرداند (پیش از انتخاب سازمان).
 */
export async function withUserScope<T>(
  db: JipDb,
  userId: string,
  fn: (trx: JipDb) => Promise<T>,
): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.current_user_id', ${userId}, true)`.execute(trx);
    return fn(trx);
  });
}

/**
 * دامنهٔ پلتفرم: برای عملیات عمداً بین‌سازمانی (worker جعبهٔ خروجی، گزارش
 * درآمد، تلاش مجدد پرداخت) که با نقش غیر-superuser باید همهٔ سازمان‌ها را
 * ببینند. فقط در همان تراکنش `app.platform_scope=on` را تنظیم می‌کند و در
 * مسیرهای کاربری هرگز نباید به‌کار رود.
 */
export async function withPlatformScope<T>(
  db: JipDb,
  fn: (trx: JipDb) => Promise<T>,
): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.platform_scope', 'on', true)`.execute(trx);
    return fn(trx);
  });
}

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
