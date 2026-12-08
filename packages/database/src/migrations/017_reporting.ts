/**
 * @jip/database — جدول export_jobs گزارش‌گیری.
 *
 * تعریف گزارش‌ها (code/formats/requiredParams) در کد و projectionها در
 * application زندگی می‌کنند؛ فقط jobهای export (وضعیت + خروجی) ذخیره می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '017_reporting',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('export_jobs').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('report_code', 'text', (c) => c.notNull())
      .addColumn('params', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('format', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('queued'))
      .addColumn('columns', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('row_count', 'integer', (c) => c.notNull().defaultTo(0))
      .addColumn('content_base64', 'text')
      .addColumn('error', 'text')
      .addColumn('idempotency_key', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('finished_at', 'timestamptz')
      .addCheckConstraint('export_jobs_format_check', sql.raw("format IN ('csv', 'json')"))
      .addCheckConstraint('export_jobs_status_check', sql.raw("status IN ('queued', 'running', 'done', 'failed')"))
      .execute();

    await db.schema.createIndex('export_jobs_org_idx').ifNotExists().on('export_jobs').column('organization_id').execute();

    await enableOrgRls(db, 'export_jobs');
  },
};
