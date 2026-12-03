/**
 * @jip/database — migration فاز 5: جداول طرف‌حساب‌ها، مخاطبین و اسناد.
 *
 * اصول:
 * - همه DDLها با `IF NOT EXISTS` تا اجرای مجدد idempotent باشد.
 * - هیچ ورودی کاربر در SQL جایگذاری نمی‌شود؛ همه مقادیر ثابت و تحت کنترل کد هستند.
 * - حجم فایل به‌صورت bigint نگهداری می‌شود (هرگز float).
 * - RLS روی جداول tenant-scoped فعال و policy آن به `app.current_organization_id`
 *   وابسته است.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

/** شناسه policy RLS برای جداول tenant-scoped. */
const TENANT_POLICY = 'tenant_isolation';

/** جداول tenant-scoped این migration. */
const TENANT_TABLES = ['parties', 'documents'] as const;

export const migration: Migration = {
  name: '003_parties',
  async up(db: Kysely<Database>): Promise<void> {
    await createParties(db);
    await createContacts(db);
    await createDocuments(db);
    await createIndexes(db);
    await enableRowLevelSecurity(db);
  },
};

async function createParties(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('parties')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) => col.notNull())
    .addColumn('type', 'text', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('phone', 'text')
    .addColumn('email', 'text')
    .addColumn('national_id', 'text')
    .addColumn('address', 'text')
    .addColumn('notes', 'text')
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createContacts(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('contacts')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('party_id', 'uuid', (col) => col.notNull())
    .addColumn('label', 'text', (col) => col.notNull())
    .addColumn('phone', 'text')
    .addColumn('email', 'text')
    .addColumn('is_primary', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createDocuments(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('documents')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) => col.notNull())
    .addColumn('owner_type', 'text', (col) => col.notNull())
    .addColumn('owner_id', 'uuid', (col) => col.notNull())
    .addColumn('file_name', 'text', (col) => col.notNull())
    .addColumn('mime_type', 'text', (col) => col.notNull())
    .addColumn('size_bytes', 'bigint', (col) => col.notNull())
    .addColumn('storage_key', 'text', (col) => col.notNull())
    .addColumn('checksum', 'text', (col) => col.notNull())
    .addColumn('uploaded_by', 'uuid')
    .addColumn('uploaded_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('is_private', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();
}

async function createIndexes(db: Kysely<Database>): Promise<void> {
  await db.schema.createIndex('parties_org_idx').ifNotExists().on('parties').column('organization_id').execute();
  await db.schema.createIndex('parties_org_type_idx').ifNotExists().on('parties').columns(['organization_id', 'type']).execute();
  await db.schema.createIndex('contacts_party_idx').ifNotExists().on('contacts').column('party_id').execute();
  await db.schema.createIndex('documents_org_idx').ifNotExists().on('documents').column('organization_id').execute();
  await db.schema.createIndex('documents_owner_idx').ifNotExists().on('documents').columns(['owner_type', 'owner_id']).execute();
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
