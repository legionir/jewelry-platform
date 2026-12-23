/**
 * @jip/database — migration فاز: سیاست‌های خواندن عمومی (RLS) برای مسیرهای
 * بدون احراز هویت سازمان: کاتالوگ عمومی (/catalog/public)، فایل‌های عمومی
 * (stored_files.is_private=false)، آگهی‌های عمومی (public_listings.visibility=
 * 'public') و پروفایل فروشندگان.
 *
 * این سیاست‌ها فقط زمانی اعمال می‌شوند که هیچ سازمانی در نشست جاری تنظیم
 * نشده باشد؛ به محض تنظیم app.current_organization_id فقط tenant_isolation
 * اجازه می‌دهد و جداسازی سازمانی دست‌نخورده می‌ماند (permissive policies OR
 * می‌شوند، پس شرط «بدون سازمان» در policy عمومی صریحاً آمده است).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

const NO_TENANT = sql`COALESCE(NULLIF(current_setting('app.current_organization_id', true), ''), '') = ''`;

const PUBLIC_POLICIES: ReadonlyArray<{ table: string; policy: string; condition: ReturnType<typeof sql> }> = [
  { table: 'brands', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT}` },
  { table: 'categories', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT}` },
  { table: 'families', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT}` },
  { table: 'designs', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT}` },
  { table: 'skus', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT} AND is_active = true` },
  { table: 'variants', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT}` },
  { table: 'stored_files', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT} AND is_private = false` },
  { table: 'public_listings', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT} AND visibility = 'public' AND unpublished_at IS NULL` },
  { table: 'seller_profiles', policy: 'public_read_no_tenant', condition: sql`${NO_TENANT}` },
];

export const migration: Migration = {
  name: '033_public_read_policies',
  async up(db: Kysely<Database>): Promise<void> {
    for (const item of PUBLIC_POLICIES) {
      await sql`ALTER TABLE IF EXISTS ${sql.id(item.table)} ENABLE ROW LEVEL SECURITY`.execute(db);
      await sql`ALTER TABLE IF EXISTS ${sql.id(item.table)} FORCE ROW LEVEL SECURITY`.execute(db);
      await sql`DROP POLICY IF EXISTS ${sql.id(item.policy)} ON ${sql.id(item.table)}`.execute(db);
      await sql`CREATE POLICY ${sql.id(item.policy)} ON ${sql.id(item.table)} FOR SELECT USING (${item.condition})`.execute(db);
    }
  },
};
