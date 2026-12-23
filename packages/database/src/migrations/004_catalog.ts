/**
 * @jip/database — migration فاز 5: جداول کاتالوگ (families/designs/skus/variants).
 *
 * اصول:
 * - همه DDLها با `IF NOT EXISTS` تا اجرای مجدد idempotent باشد.
 * - هیچ ورودی کاربر در SQL جایگذاری نمی‌شود؛ همه مقادیر ثابت و تحت کنترل کد هستند.
 * - وزن همیشه NUMERIC(20,6) و به‌صورت string نگهداری می‌شود (هرگز float).
 * - عیار بر مبنای 1000 ذخیره می‌شود (integer).
 * - RLS روی جداول tenant-scoped فعال و policy آن به `app.current_organization_id`
 *   وابسته است.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';
import { enableChildRls } from './rls.ts';

/** شناسه policy RLS برای جداول tenant-scoped. */
const TENANT_POLICY = 'tenant_isolation';

/** جداول tenant-scoped این migration (والد مستقیم organization_id دارند). */
const TENANT_TABLES = ['families', 'designs', 'skus'] as const;

export const migration: Migration = {
  name: '004_catalog',
  async up(db: Kysely<Database>): Promise<void> {
    await createFamilies(db);
    await createDesigns(db);
    await createSkus(db);
    await createVariants(db);
    await createIndexes(db);
    await enableRowLevelSecurity(db);
  },
};

async function createFamilies(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('families')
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
    .addUniqueConstraint('families_org_code_unique', ['organization_id', 'code'])
    .execute();
}

async function createDesigns(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('designs')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) => col.notNull())
    .addColumn('family_id', 'uuid', (col) => col.notNull())
    .addColumn('code', 'text', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('description', 'text', (col) => col.notNull().defaultTo(''))
    .addColumn('default_fineness', 'integer', (col) => col.notNull().defaultTo(750))
    .addColumn('default_weight_g', 'numeric', (col) => col.notNull().defaultTo('0'))
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('designs_org_code_unique', ['organization_id', 'code'])
    .execute();
}

async function createSkus(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('skus')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) => col.notNull())
    .addColumn('design_id', 'uuid', (col) => col.notNull())
    .addColumn('sku_code', 'text', (col) => col.notNull())
    .addColumn('barcode', 'text')
    .addColumn('description', 'text', (col) => col.notNull().defaultTo(''))
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('skus_org_code_unique', ['organization_id', 'sku_code'])
    .execute();
}

async function createVariants(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('variants')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('sku_id', 'uuid', (col) => col.notNull())
    .addColumn('attribute_key', 'text', (col) => col.notNull())
    .addColumn('attribute_value', 'text', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('variants_sku_key_unique', ['sku_id', 'attribute_key'])
    .execute();
}

async function createIndexes(db: Kysely<Database>): Promise<void> {
  await db.schema.createIndex('families_org_idx').ifNotExists().on('families').column('organization_id').execute();
  await db.schema.createIndex('designs_org_idx').ifNotExists().on('designs').column('organization_id').execute();
  await db.schema.createIndex('designs_family_idx').ifNotExists().on('designs').column('family_id').execute();
  await db.schema.createIndex('skus_org_idx').ifNotExists().on('skus').column('organization_id').execute();
  await db.schema.createIndex('skus_design_idx').ifNotExists().on('skus').column('design_id').execute();
  await db.schema.createIndex('variants_sku_idx').ifNotExists().on('variants').column('sku_id').execute();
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

  // variants ستون organization_id ندارد؛ RLS آن از طریق والد (skus) اعمال می‌شود.
  await enableChildRls(db, 'variants', 'skus', 'id', 'sku_id');
}
