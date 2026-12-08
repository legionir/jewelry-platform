/**
 * @jip/database — جداول consumer-discovery.
 *
 * تفکیک ایزولاسیون: پروفایل فروشنده و علاقه‌مندی/استعلام بر اساس سازمان
 * فروشنده RLS می‌شوند؛ favorites/inquiries مصرف‌کننده بدون organization_id
 * هستند — ایزولاسیون آن‌ها در لایه application با consumer_key است (همان
 * قراردادی که تست‌های routes پوشش می‌دهند)، پس RLS روی آن دو جدول فعال
 * نمی‌شود تا جریان مصرف‌کننده مهمان نشکند. دسترسی مستقیم دیتابیس به این
 * دو جدول فقط از نقش سرویس مجاز است.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '018_discovery',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('seller_profiles').ifNotExists()
      .addColumn('organization_id', 'uuid', (c) => c.primaryKey())
      .addColumn('display_name', 'text', (c) => c.notNull())
      .addColumn('city', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('bio', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('capabilities', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('verified', 'boolean', (c) => c.notNull().defaultTo(false))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createTable('inquiries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('seller_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('consumer_key', 'text', (c) => c.notNull())
      .addColumn('listing_ref', 'text')
      .addColumn('message', 'text', (c) => c.notNull())
      .addColumn('contact', 'text', (c) => c.notNull())
      .addColumn('consent_given', 'boolean', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('new'))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('due_at', 'timestamptz', (c) => c.notNull())
      .addColumn('answered_at', 'timestamptz')
      .addColumn('answer_message', 'text')
      .addColumn('closed_at', 'timestamptz')
      .addCheckConstraint('inquiries_status_check', sql.raw("status IN ('new', 'answered', 'closed')"))
      .execute();

    await db.schema.createTable('favorites').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('consumer_key', 'text', (c) => c.notNull())
      .addColumn('kind', 'text', (c) => c.notNull())
      .addColumn('ref_id', 'text', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('favorites_consumer_unique', ['consumer_key', 'kind', 'ref_id'])
      .addCheckConstraint('favorites_kind_check', sql.raw("kind IN ('seller', 'listing')"))
      .execute();

    await db.schema.createTable('moderation_reports').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('target_type', 'text', (c) => c.notNull())
      .addColumn('target_org_id', 'uuid', (c) => c.notNull())
      .addColumn('target_id', 'text', (c) => c.notNull())
      .addColumn('reason', 'text', (c) => c.notNull())
      .addColumn('reporter_contact', 'text')
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('pending'))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('reviewed_at', 'timestamptz')
      .addCheckConstraint('moderation_reports_target_check', sql.raw("target_type IN ('seller', 'listing', 'inquiry')"))
      .addCheckConstraint('moderation_reports_status_check', sql.raw("status IN ('pending', 'actioned', 'dismissed')"))
      .execute();

    await db.schema.createIndex('inquiries_seller_idx').ifNotExists().on('inquiries').column('seller_organization_id').execute();
    await db.schema.createIndex('favorites_consumer_idx').ifNotExists().on('favorites').column('consumer_key').execute();

    await enableOrgRls(db, 'seller_profiles');
  },
};
