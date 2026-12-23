/**
 * Network context — migration فاز 5: جداول روابط تجاری و موافقت‌های اشتراک داده.
 *
 * اصول:
 * - همه DDLها با `IF NOT EXISTS` تا اجرای مجدد idempotent باشد.
 * - هیچ ورودی کاربر در SQL جایگذاری نمی‌شود؛ همه مقادیر ثابت و تحت کنترل کد هستند.
 * - tenant isolation دوگانه:
 *   - business_relationships: policy اجازه می‌دهد فقط اگر سازمان جاری یکی از
 *     دو طرف (from/to) باشد.
 *   - data_share_consents: policy بر اساس مالک داده (owner_organization_id).
 * - RLS روی هر دو جدول فعال و FORCE می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

/** شناسه policy RLS. */
const TENANT_POLICY = 'tenant_isolation';
/** تنظیم context سازمانی که RLS به آن وابسته است. */
const TENANT_SETTING = 'app.current_organization_id';

export const migration: Migration = {
  name: '005_network',
  async up(db: Kysely<Database>): Promise<void> {
    await createBusinessRelationships(db);
    await createDataShareConsents(db);
    await createIndexes(db);
    await enableRowLevelSecurity(db);
  },
};

async function createBusinessRelationships(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('business_relationships')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('from_organization_id', 'uuid', (col) => col.notNull())
    .addColumn('to_organization_id', 'uuid', (col) => col.notNull())
    .addColumn('type', 'text', (col) => col.notNull())
    .addColumn('status', 'text', (col) => col.notNull().defaultTo('pending'))
    .addColumn('requested_by', 'uuid')
    .addColumn('requested_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('responded_at', 'timestamptz')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('business_relationships_pair_unique', [
      'from_organization_id',
      'to_organization_id',
    ])
    .addCheckConstraint('business_relationships_not_self', sql`from_organization_id <> to_organization_id`)
    .addCheckConstraint(
      'business_relationships_type_check',
      sql`type IN ('supplier', 'customer', 'partner')`,
    )
    .addCheckConstraint(
      'business_relationships_status_check',
      sql`status IN ('pending', 'active', 'revoked', 'rejected')`,
    )
    .execute();
}

async function createDataShareConsents(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('data_share_consents')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('relationship_id', 'uuid', (col) => col.notNull())
    .addColumn('owner_organization_id', 'uuid', (col) => col.notNull())
    .addColumn('consumer_organization_id', 'uuid', (col) => col.notNull())
    .addColumn('scope', 'text', (col) => col.notNull())
    .addColumn('granted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('expires_at', 'timestamptz')
    .addCheckConstraint(
      'data_share_consents_scope_check',
      sql`scope IN ('catalog:read', 'price:read', 'contact:read')`,
    )
    .execute();
}

async function createIndexes(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createIndex('business_relationships_from_idx')
    .ifNotExists()
    .on('business_relationships')
    .column('from_organization_id')
    .execute();
  await db.schema
    .createIndex('business_relationships_to_idx')
    .ifNotExists()
    .on('business_relationships')
    .column('to_organization_id')
    .execute();
  await db.schema
    .createIndex('data_share_consents_relationship_idx')
    .ifNotExists()
    .on('data_share_consents')
    .column('relationship_id')
    .execute();
  await db.schema
    .createIndex('data_share_consents_owner_idx')
    .ifNotExists()
    .on('data_share_consents')
    .column('owner_organization_id')
    .execute();
}

/**
 * فعال‌سازی RLS با policy متناظر با هر جدول.
 */
async function enableRowLevelSecurity(db: Kysely<Database>): Promise<void> {
  // مقدار ثابت و تحت کنترل کد؛ هیچ ورودی کاربر در SQL جایگذاری نمی‌شود.
  // نام تنظیم با sql.raw درج می‌شود چون CREATE POLICY پارامتر bind نمی‌پذیرد.
  const currentOrganization = sql`NULLIF(current_setting(${sql.raw("'" + TENANT_SETTING + "'")}, true), '')::uuid`;

  await sql`ALTER TABLE IF EXISTS ${sql.id('business_relationships')} ENABLE ROW LEVEL SECURITY`.execute(db);
  await sql`ALTER TABLE IF EXISTS ${sql.id('business_relationships')} FORCE ROW LEVEL SECURITY`.execute(db);
  await sql`DROP POLICY IF EXISTS ${sql.id(TENANT_POLICY)} ON ${sql.id('business_relationships')}`.execute(db);
  await sql`
    CREATE POLICY ${sql.id(TENANT_POLICY)} ON ${sql.id('business_relationships')}
    USING (
      from_organization_id = ${currentOrganization}
      OR to_organization_id = ${currentOrganization}
    )
    WITH CHECK (
      from_organization_id = ${currentOrganization}
      OR to_organization_id = ${currentOrganization}
    )
  `.execute(db);

  await sql`ALTER TABLE IF EXISTS ${sql.id('data_share_consents')} ENABLE ROW LEVEL SECURITY`.execute(db);
  await sql`ALTER TABLE IF EXISTS ${sql.id('data_share_consents')} FORCE ROW LEVEL SECURITY`.execute(db);
  await sql`DROP POLICY IF EXISTS ${sql.id(TENANT_POLICY)} ON ${sql.id('data_share_consents')}`.execute(db);
  await sql`
    CREATE POLICY ${sql.id(TENANT_POLICY)} ON ${sql.id('data_share_consents')}
    USING (owner_organization_id = ${currentOrganization})
    WITH CHECK (owner_organization_id = ${currentOrganization})
  `.execute(db);
}