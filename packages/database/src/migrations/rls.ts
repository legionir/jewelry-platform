/**
 * @jip/database — helperهای مشترک RLS برای migrationها.
 *
 * همه SQLها رشته‌های ثابت و تحت کنترل کد هستند؛ هیچ ورودی کاربر در آن‌ها
 * جایگذاری نمی‌شود. نام جدول از فهرست ثابت هر migration می‌آید.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';

/** نام policy یکسان همه جدول‌ها. */
export const TENANT_POLICY = 'tenant_isolation';

/** عبارت خواندن سازمان جاری (fail-closed: بدون context هیچ ردیفی دیده نمی‌شود). */
export const CURRENT_ORG =
  "NULLIF(current_setting('app.current_organization_id', true), '')::uuid";

/** فعال‌سازی RLS روی جدول دارای ستون organization_id. */
export async function enableOrgRls(db: Kysely<Database>, table: string): Promise<void> {
  await sql.raw('ALTER TABLE IF EXISTS ' + table + ' ENABLE ROW LEVEL SECURITY').execute(db);
  await sql.raw('ALTER TABLE IF EXISTS ' + table + ' FORCE ROW LEVEL SECURITY').execute(db);
  await sql.raw('DROP POLICY IF EXISTS ' + TENANT_POLICY + ' ON ' + table).execute(db);
  await sql.raw(
    'CREATE POLICY ' + TENANT_POLICY + ' ON ' + table +
    ' USING (organization_id IS NOT NULL AND organization_id = ' + CURRENT_ORG + ')' +
    ' WITH CHECK (organization_id IS NOT NULL AND organization_id = ' + CURRENT_ORG + ')',
  ).execute(db);
}

/** فعال‌سازی RLS روی جدول فرزند (مالکیت از طریق جدول والد). */
export async function enableChildRls(
  db: Kysely<Database>,
  table: string,
  parentTable: string,
  parentKey: string,
  childKey: string,
): Promise<void> {
  const check =
    'EXISTS (SELECT 1 FROM ' + parentTable +
    ' WHERE ' + parentTable + '.' + parentKey + ' = ' + table + '.' + childKey +
    ' AND ' + parentTable + '.organization_id = ' + CURRENT_ORG + ')';
  await sql.raw('ALTER TABLE IF EXISTS ' + table + ' ENABLE ROW LEVEL SECURITY').execute(db);
  await sql.raw('ALTER TABLE IF EXISTS ' + table + ' FORCE ROW LEVEL SECURITY').execute(db);
  await sql.raw('DROP POLICY IF EXISTS ' + TENANT_POLICY + ' ON ' + table).execute(db);
  await sql.raw(
    'CREATE POLICY ' + TENANT_POLICY + ' ON ' + table +
    ' USING (' + check + ') WITH CHECK (' + check + ')',
  ).execute(db);
}
