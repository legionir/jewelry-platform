/**
 * @jip/database — جداول sales (محموله فروش + مرجوعی).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls, enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '013_sales',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('sales_shipments').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('buyer_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('sales_order_id', 'text', (c) => c.notNull())
      .addColumn('source_purchase_order_id', 'text', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('total_rial', 'bigint', (c) => c.notNull().defaultTo(0))
      .addColumn('shipped_quantity', 'numeric', (c) => c.notNull().defaultTo('0'))
      .addColumn('returned_quantity', 'numeric', (c) => c.notNull().defaultTo('0'))
      .addColumn('version', 'integer', (c) => c.notNull().defaultTo(1))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('shipped_at', 'timestamptz')
      .addColumn('closed_at', 'timestamptz')
      .addColumn('dispute_reason', 'text')
      .addColumn('cancel_reason', 'text')
      .addUniqueConstraint('sales_shipments_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint(
        'sales_shipments_status_check',
        sql.raw("status IN ('draft', 'shipped', 'partially_delivered', 'delivered', 'disputed', 'closed', 'cancelled')"),
      )
      .execute();

    await db.schema.createTable('sales_returns').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('shipment_id', 'uuid', (c) => c.notNull())
      .addColumn('sales_order_id', 'text', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('total_rial', 'bigint', (c) => c.notNull().defaultTo(0))
      .addColumn('reason', 'text', (c) => c.notNull())
      .addColumn('returned_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('version', 'integer', (c) => c.notNull().defaultTo(1))
      .execute();

    await db.schema.createIndex('sales_shipments_org_idx').ifNotExists().on('sales_shipments').column('organization_id').execute();
    await db.schema.createIndex('sales_returns_shipment_idx').ifNotExists().on('sales_returns').column('shipment_id').execute();

    await enableOrgRls(db, 'sales_shipments');
    await enableChildRls(db, 'sales_returns', 'sales_shipments', 'id', 'shipment_id');
  },
};
