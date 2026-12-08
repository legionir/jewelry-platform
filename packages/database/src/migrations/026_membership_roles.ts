/**
 * @jip/database — جدول membership_roles (نقش‌های چندگانه با scope).
 *
 * DATA_MODEL §3: membership_id/role_code/scope_type/scope_id.
 * پوشش scope انبار/شعبه برای Warehouse Operator و Karigar.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '026_membership_roles',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('membership_roles').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('membership_id', 'uuid', (c) => c.notNull().references('memberships.id').onDelete('cascade'))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('role_code', 'text', (c) => c.notNull())
      .addColumn('scope_type', 'text', (c) => c.notNull().defaultTo('organization'))
      .addColumn('scope_id', 'text')
      .addColumn('assigned_by', 'uuid')
      .addColumn('assigned_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('revoked_at', 'timestamptz')
      .addCheckConstraint(
        'membership_roles_scope_check',
        sql.raw("scope_type IN ('organization', 'branch', 'warehouse')"),
      )
      .addUniqueConstraint('membership_roles_unique', ['membership_id', 'role_code', 'scope_type'])
      .execute();
    await db.schema.createIndex('membership_roles_org_idx').ifNotExists().on('membership_roles').column('organization_id').execute();
    await db.schema.createIndex('membership_roles_member_idx').ifNotExists().on('membership_roles').column('membership_id').execute();
    await enableOrgRls(db, 'membership_roles');
  },
};
