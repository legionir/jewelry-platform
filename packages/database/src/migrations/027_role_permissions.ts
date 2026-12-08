/**
 * @jip/database — جدول role_permissions (نگاشت قابل‌تنظیم نقش→مجوز).
 *
 * DATA_MODEL §3: authorization.role_permissions — role_code/permission_code/
 * resource_scope/effect. پیش‌فرض‌های پلتفرم نسخه‌دار در کد (seed) و override
 * سطح سازمان از پنل در این جدول. فقط allow-list مجاز؛ deny سازمانی برای
 * سلب مجوز پایه پشتیبانی می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '027_role_permissions',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('role_permissions').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('role_code', 'text', (c) => c.notNull())
      .addColumn('permission_code', 'text', (c) => c.notNull())
      .addColumn('resource_scope', 'text', (c) => c.notNull().defaultTo('organization'))
      .addColumn('effect', 'text', (c) => c.notNull().defaultTo('allow'))
      .addColumn('seed_version', 'integer', (c) => c.notNull().defaultTo(1))
      .addColumn('updated_by', 'uuid')
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('role_permissions_effect_check', sql.raw("effect IN ('allow', 'deny')"))
      .addUniqueConstraint('role_permissions_unique', ['organization_id', 'role_code', 'permission_code'])
      .execute();
    await db.schema.createIndex('role_permissions_org_idx').ifNotExists().on('role_permissions').column('organization_id').execute();
    await enableOrgRls(db, 'role_permissions');
  },
};
