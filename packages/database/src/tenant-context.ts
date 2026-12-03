/**
 * @jip/database — مدیریت context سازمانی (tenant) روی یک اتصال Kysely.
 *
 * تصمیم غیرقابل مذاکره Master Prompt:
 *   «RLS از طریق SET LOCAL app.current_organization_id داخل transaction»
 *
 * چرا `SET LOCAL`؟
 *   این تنظیم فقط تا پایان transaction معتبر است و با commit/rollback به‌طور
 *   خودکار پاک می‌شود؛ بنابراین context بین requestها روی اتصال استخر نشت
 *   نمی‌کند. استفاده از `SET` (بدون LOCAL) ممنوع است چون روی session می‌ماند.
 *
 * امنیت:
 *   شناسه سازمان به‌عنوان پارامتر bind به `setConfig` داده می‌شود و هرگز با
 *   string interpolation در SQL جایگذاری نمی‌شود.
 *
 * Transaction-local context:
 *   `AsyncLocalStorage` از `node:async_hooks` برای ذخیره context سازمان در
 *   سطح request استفاده می‌شود. این تضمین می‌کند که context فقط در طول async
 *   chain فعلی (یک request یا یک transaction) در دسترس است و بین requestها
 *   نشت نمی‌کند (trx-local، نه global).
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { sql, type Kysely } from 'kysely';
import type { Database } from './schema.ts';

/** نام تنظیم session که RLS policy به آن وابسته است. */
export const TENANT_SETTING = 'app.current_organization_id';

/**
 * ذخیره context سازمان در سطح async (request-local).
 * AsyncLocalStorage تضمین می‌کند که context فقط در طول async chain فعلی
 * (یک request یا یک transaction) در دسترس است و بین requestها نشت نمی‌کند.
 */
export const tenantStorage = new AsyncLocalStorage<{ organizationId: string | null }>();

/** تنظیم context سازمان (فراخوانی‌شده توسط Fastify hook یا با تenant). */
export function setTenantContext(organizationId: string | null): void {
  tenantStorage.enterWith({ organizationId });
}

/** دریافت context سازمان فعلی. null اگر تنظیم نشده باشد. */
export function getTenantContext(): string | null {
  const store = tenantStorage.getStore();
  return store?.organizationId ?? null;
}

/** دریافت context سازمان یا پرتاب ForbiddenError اگر تنظیم نشده باشد. */
export function requireTenantContext(): string {
  const organizationId = getTenantContext();
  if (!organizationId) {
    throw new ForbiddenError('Tenant context is required. Set x-organization-id header or call setTenantContext first.');
  }
  return organizationId;
}

/** خطای 403 وقتی context سازمان تنظیم نشده باشد. */
export class ForbiddenError extends Error {
  readonly code = 'FORBIDDEN';
  readonly statusCode = 403;
  constructor(message = 'Tenant context is required') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/**
 * اجرای یک تابع در بستر سازمان مشخص.
 *
 * یک transaction باز می‌کند، `SET LOCAL app.current_organization_id` را اعمال
 * می‌کند، سپس `fn` را با همان transaction صدا می‌زند. در صورت خطا transaction
 * rollback می‌شود و تنظیم LOCAL نیز پاک می‌شود.
 *
 * @param db نمونه Kysely (اتصال از استخر).
 * @param organizationId شناسه سازمان؛ باید UUID معتبر باشد.
 * @param fn تابعی که داخل transaction اجرا می‌شود.
 * @returns خروجی `fn`.
 */
export async function withTenant<T>(
  db: Kysely<Database>,
  organizationId: string,
  fn: (trx: Kysely<Database>) => Promise<T>,
): Promise<T> {
  assertUuid(organizationId);

  return db.transaction().execute(async (trx) => {
    await setLocalOrganizationId(trx, organizationId);
    return fn(trx);
  });
}

/**
 * اعمال `SET LOCAL` روی transaction جاری.
 *
 * از `set_config(..., ..., true)` استفاده می‌کنیم که معادل `SET LOCAL` است و
 * مقدار را به‌عنوان پارامتر bind می‌پذیرد (بدون interpolation).
 * پارامتر سوم `true` یعنی اثر فقط تا پایان transaction معتبر است.
 */
export async function setLocalOrganizationId(
  db: Kysely<Database>,
  organizationId: string,
): Promise<void> {
  assertUuid(organizationId);

  await sql`SELECT set_config(${sql.lit(TENANT_SETTING)}, ${organizationId}, true)`.execute(db);
}

/** اعتبارسنجی سبک UUID برای جلوگیری از مقادیر نامعتبر در تنظیم session. */
export function assertUuid(value: string): void {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(value)) {
    throw new Error(`withTenant: organizationId must be a valid UUID, got: ${value}`);
  }
}
