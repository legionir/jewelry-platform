/**
 * @jip/database — سفارش‌های مصرف‌کننده (۲.۱).
 *
 * هر سفارش متعلق به سازمان خریدار (سازمان شخصی/کسب‌وکار مصرف‌کننده) است و
 * `seller_org_id` فروشنده را فقط به‌عنوان مرجع نگه می‌دارد؛ بنابراین RLS
 * سازمانی بدون استثنا برقرار است و مصرف‌کننده فقط سفارش‌های سازمان خودش را
 * می‌بیند. چرخهٔ وضعیت: pending_payment → paid → fulfilled یا cancelled.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '047_consumer_orders',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema
      .createTable('consumer_orders')
      .ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('consumer_id', 'text', (c) => c.notNull())
      .addColumn('number', 'text', (c) => c.notNull())
      .addColumn('seller_org_id', 'uuid', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('pending_payment'))
      .addColumn('items', 'jsonb', (c) => c.notNull())
      .addColumn('total_rial', 'bigint', (c) => c.notNull())
      .addColumn('note', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('payment_method', 'text')
      .addColumn('payment_ref', 'text')
      .addColumn('paid_at', 'timestamptz')
      .addColumn('fulfilled_at', 'timestamptz')
      .addColumn('cancelled_at', 'timestamptz')
      .addColumn('cancel_reason', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('consumer_orders_org_number_unique', ['organization_id', 'number'])
      .addCheckConstraint(
        'consumer_orders_status_check',
        sql.raw("status IN ('pending_payment', 'paid', 'fulfilled', 'cancelled')"),
      )
      .addCheckConstraint('consumer_orders_total_positive', sql.raw('total_rial > 0'))
      .execute();

    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS consumer_orders_org_payment_ref_unique
      ON consumer_orders (organization_id, payment_ref)
      WHERE payment_ref IS NOT NULL
    `.execute(db);

    await sql`
      CREATE INDEX IF NOT EXISTS consumer_orders_org_consumer_idx
      ON consumer_orders (organization_id, consumer_id, created_at DESC)
    `.execute(db);

    await enableOrgRls(db, 'consumer_orders');
  },
};
