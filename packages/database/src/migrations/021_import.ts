/**
 * @jip/database — جداول import (batch و mapping).
 *
 * batchId رشته‌ای است که import-batch domain تولید می‌کند؛ کلید اصلی text.
 * گزارش‌ها (dry-run/reconciliation/progress) snapshot داخل batch‌اند (jsonb).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '021_import',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('import_batches').ifNotExists()
      .addColumn('batch_id', 'text', (c) => c.primaryKey())
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull())
      .addColumn('format', 'text', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('dry_run_report', 'jsonb')
      .addColumn('commit_progress', 'jsonb')
      .addColumn('reconciliation_report', 'jsonb')
      .addCheckConstraint('import_batches_status_check', sql.raw("status IN ('dry_run', 'committed')"))
      .execute();

    await db.schema.createTable('import_mappings').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('format', 'text', (c) => c.notNull())
      .addColumn('column_map', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createIndex('import_batches_org_idx').ifNotExists().on('import_batches').column('organization_id').execute();

    await enableOrgRls(db, 'import_batches');
    await enableOrgRls(db, 'import_mappings');
  },
};
