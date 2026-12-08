/**
 * @jip/database — جداول platform-admin.
 *
 * tenant_records و support_tickets سازمان‌محور و RLSدارند. provider_records و
 * admin_audit_entries سطح پلتفرم‌اند و سازمان جاری معنادار ندارند — RLS روی
 * آن‌ها فعال نمی‌شود و خواندن/نوشتن مستقیم فقط از نقش سرویس (بای‌پس RLS)
 * مجاز است؛ مسیر HTTP آن‌ها از قبل با x-platform-key محافظت می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '019_platform_admin',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('tenant_records').ifNotExists()
      .addColumn('organization_id', 'uuid', (c) => c.primaryKey())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('plan_code', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('active'))
      .addColumn('suspend_reason', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('tenant_records_status_check', sql.raw("status IN ('active', 'suspended')"))
      .execute();

    await db.schema.createTable('support_tickets').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('subject', 'text', (c) => c.notNull())
      .addColumn('message', 'text', (c) => c.notNull())
      .addColumn('priority', 'text', (c) => c.notNull().defaultTo('normal'))
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('open'))
      .addColumn('assignee', 'text')
      .addColumn('resolution', 'text')
      .addColumn('trail', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('support_tickets_priority_check', sql.raw("priority IN ('low', 'normal', 'high')"))
      .addCheckConstraint('support_tickets_status_check', sql.raw("status IN ('open', 'in-progress', 'resolved')"))
      .execute();

    await db.schema.createTable('provider_records').ifNotExists()
      .addColumn('kind', 'text', (c) => c.primaryKey())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('unknown'))
      .addColumn('latency_ms', 'integer')
      .addColumn('message', 'text')
      .addColumn('mode', 'text', (c) => c.notNull().defaultTo('auto'))
      .addColumn('history', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('provider_records_kind_check', sql.raw("kind IN ('sms', 'payment', 'tax', 'rate')"))
      .addCheckConstraint('provider_records_status_check', sql.raw("status IN ('unknown', 'up', 'degraded', 'down')"))
      .execute();

    await db.schema.createTable('admin_audit_entries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('actor_org', 'text', (c) => c.notNull())
      .addColumn('action', 'text', (c) => c.notNull())
      .addColumn('target', 'text')
      .addColumn('detail', 'text')
      .execute();

    await db.schema.createIndex('support_tickets_org_idx').ifNotExists().on('support_tickets').column('organization_id').execute();

    await enableOrgRls(db, 'tenant_records');
    await enableOrgRls(db, 'support_tickets');
  },
};
