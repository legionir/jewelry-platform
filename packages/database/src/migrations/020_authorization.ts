/**
 * @jip/database — جدول sensitive_approvals (تأیید دومرحله‌ای اقدامات حساس).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '020_authorization',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('sensitive_approvals').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('action', 'text', (c) => c.notNull())
      .addColumn('payload', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('requested_by', 'uuid', (c) => c.notNull())
      .addColumn('requested_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('expires_at', 'timestamptz', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('pending'))
      .addColumn('decided_by', 'uuid')
      .addColumn('decided_at', 'timestamptz')
      .addColumn('reason', 'text')
      .addCheckConstraint(
        'sensitive_approvals_status_check',
        sql.raw("status IN ('pending', 'approved', 'rejected', 'expired')"),
      )
      .execute();

    await db.schema.createIndex('sensitive_approvals_org_idx').ifNotExists().on('sensitive_approvals').column('organization_id').execute();

    await enableOrgRls(db, 'sensitive_approvals');
  },
};
