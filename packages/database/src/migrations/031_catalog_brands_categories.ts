/**
 * @jip/database — migration فاز: برندها و دسته‌بندی‌های کاتالوگ + ستون دسته‌بندی SKU.
 *
 * اصول:
 * - همه DDLها با `IF NOT EXISTS` تا اجرای مجدد idempotent باشد.
 * - ستون category_id روی skus به‌صورت nullable اضافه می‌شود تا رکوردهای قدیمی
 *   (پیش از این مهاجرت) معتبر بمانند؛ لایه دامنه/API برای رکوردهای جدید
 *   دسته‌بندی را الزامی می‌کند.
 * - RLS روی جداول tenant-scoped فعال و policy آن به `app.current_organization_id`
 *   وابسته است (همان policy سراسری tenant_isolation).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

/** شناسه policy RLS برای جداول tenant-scoped. */
const TENANT_POLICY = 'tenant_isolation';

/** جداول tenant-scoped این migration. */
const TENANT_TABLES = ['brands', 'categories'] as const;

export const migration: Migration = {
  name: '031_catalog_brands_categories',
  async up(db: Kysely<Database>): Promise<void> {
    await createBrands(db);
    await createCategories(db);
    await addSkuCategoryColumn(db);
    await createIndexes(db);
    await enableRowLevelSecurity(db);
  },
};

async function createBrands(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('brands')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) => col.notNull())
    .addColumn('code', 'text', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('description', 'text', (col) => col.notNull().defaultTo(''))
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('brands_org_code_unique', ['organization_id', 'code'])
    .execute();
}

async function createCategories(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('categories')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) => col.notNull())
    .addColumn('brand_id', 'uuid', (col) => col.notNull())
    .addColumn('code', 'text', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('description', 'text', (col) => col.notNull().defaultTo(''))
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('categories_org_code_unique', ['organization_id', 'code'])
    .execute();
}

async function addSkuCategoryColumn(db: Kysely<Database>): Promise<void> {
  await sql`ALTER TABLE IF EXISTS skus ADD COLUMN IF NOT EXISTS category_id uuid`.execute(db);
}

async function createIndexes(db: Kysely<Database>): Promise<void> {
  await db.schema.createIndex('brands_org_idx').ifNotExists().on('brands').column('organization_id').execute();
  await db.schema.createIndex('categories_org_idx').ifNotExists().on('categories').column('organization_id').execute();
  await db.schema.createIndex('categories_brand_idx').ifNotExists().on('categories').column('brand_id').execute();
  await db.schema.createIndex('skus_category_idx').ifNotExists().on('skus').column('category_id').execute();
}

/**
 * فعال‌سازی RLS روی جداول tenant-scoped (همان policy migration اولیه).
 */
async function enableRowLevelSecurity(db: Kysely<Database>): Promise<void> {
  for (const table of TENANT_TABLES) {
    await sql`ALTER TABLE IF EXISTS ${sql.id(table)} ENABLE ROW LEVEL SECURITY`.execute(db);
    await sql`ALTER TABLE IF EXISTS ${sql.id(table)} FORCE ROW LEVEL SECURITY`.execute(db);

    await sql`DROP POLICY IF EXISTS ${sql.id(TENANT_POLICY)} ON ${sql.id(table)}`.execute(db);

    await sql`
      CREATE POLICY ${sql.id(TENANT_POLICY)} ON ${sql.id(table)}
      USING (
        organization_id IS NOT NULL
        AND organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
      )
      WITH CHECK (
        organization_id IS NOT NULL
        AND organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
      )
    `.execute(db);
  }
}
