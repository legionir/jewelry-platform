/**
 * @jip/database — جداول documents مستقل (template/versioned-file).
 *
 * جدول legacy «documents» (003، مالکیت party/catalog) دست‌نخورده می‌ماند؛
 * این context نسخه templateدار با version الزامی را مدل می‌کند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '016_documents',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('document_templates').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('is_active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('document_templates_org_code_unique', ['organization_id', 'code'])
      .execute();

    await db.schema.createTable('document_template_versions').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('template_id', 'uuid', (c) => c.notNull())
      .addColumn('version', 'integer', (c) => c.notNull())
      .addColumn('schema', 'text', (c) => c.notNull())
      .addColumn('effective_from', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('effective_to', 'timestamptz')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('document_template_versions_unique', ['template_id', 'version'])
      .execute();

    await db.schema.createTable('stored_files').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('owner_type', 'text', (c) => c.notNull())
      .addColumn('owner_id', 'text', (c) => c.notNull())
      .addColumn('file_name', 'text', (c) => c.notNull())
      .addColumn('mime_type', 'text', (c) => c.notNull())
      .addColumn('size_bytes', 'bigint', (c) => c.notNull())
      .addColumn('storage_key', 'text', (c) => c.notNull())
      .addColumn('checksum', 'text', (c) => c.notNull())
      .addColumn('template_id', 'uuid')
      .addColumn('template_version', 'integer')
      .addColumn('idempotency_key', 'text')
      .addColumn('uploaded_by', 'uuid')
      .addColumn('uploaded_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('is_private', 'boolean', (c) => c.notNull().defaultTo(true))
      .addUniqueConstraint('stored_files_idem_unique', ['organization_id', 'idempotency_key'])
      .addCheckConstraint(
        'stored_files_owner_check',
        sql.raw("owner_type IN ('party', 'catalog', 'order', 'organization')"),
      )
      .addCheckConstraint(
        'stored_files_mime_check',
        sql.raw("mime_type IN ('image/png', 'image/jpeg', 'application/pdf')"),
      )
      .execute();

    await db.schema.createIndex('stored_files_org_idx').ifNotExists().on('stored_files').column('organization_id').execute();
    await db.schema.createIndex('stored_files_owner_idx').ifNotExists().on('stored_files').columns(['owner_type', 'owner_id']).execute();

    await enableOrgRls(db, 'document_templates');
    await enableOrgRls(db, 'document_template_versions');
    await enableOrgRls(db, 'stored_files');
  },
};
