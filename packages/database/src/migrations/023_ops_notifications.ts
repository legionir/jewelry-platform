/**
 * @jip/database — جداول ops (snapshot) و notifications.
 *
 * snapshotهای ops سازمان‌محورند با یک استثنا: snapshot با organization_id
 * تهی، snapshot سطح پلتفرم است و برای همه نقش‌های مجاز خواندنی است.
 * notifications همیشه سازمان‌محور است (اعلان سازمانی broadcast هم
 * organization_id دارد و user_id تهی).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls, CURRENT_ORG, TENANT_POLICY } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '023_ops_notifications',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('ops_snapshots').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid')
      .addColumn('description', 'text', (c) => c.notNull())
      .addColumn('data', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createTable('notifications').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('user_id', 'uuid')
      .addColumn('type', 'text', (c) => c.notNull())
      .addColumn('title', 'text', (c) => c.notNull())
      .addColumn('body', 'text', (c) => c.notNull())
      .addColumn('data', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('read_at', 'timestamptz')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createIndex('notifications_org_idx').ifNotExists().on('notifications').column('organization_id').execute();
    await db.schema.createIndex('notifications_user_idx').ifNotExists().on('notifications').column('user_id').execute();

    await sql.raw('ALTER TABLE IF EXISTS ops_snapshots ENABLE ROW LEVEL SECURITY').execute(db);
    await sql.raw('ALTER TABLE IF EXISTS ops_snapshots FORCE ROW LEVEL SECURITY').execute(db);
    await sql.raw('DROP POLICY IF EXISTS ' + TENANT_POLICY + ' ON ops_snapshots').execute(db);
    await sql.raw(
      'CREATE POLICY ' + TENANT_POLICY + ' ON ops_snapshots' +
      ' USING (organization_id IS NULL OR organization_id = ' + CURRENT_ORG + ')' +
      ' WITH CHECK (organization_id IS NULL OR organization_id = ' + CURRENT_ORG + ')',
    ).execute(db);

    await enableOrgRls(db, 'notifications');
  },
};
