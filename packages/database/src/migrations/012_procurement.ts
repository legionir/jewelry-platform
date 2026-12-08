/**
 * @jip/database — جداول procurement (RFQ/quotation/ purchase-order / change-request /
 * mirror sales-order). اسناد دو طرف مستقل‌اند و فقط با source_* به هم ارجاع می‌دهند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls, enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '012_procurement',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('rfqs').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('source_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('requested_delivery_date', 'date')
      .addColumn('notes', 'text')
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('submitted_at', 'timestamptz')
      .addColumn('closed_at', 'timestamptz')
      .addColumn('cancel_reason', 'text')
      .addUniqueConstraint('rfqs_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint('rfqs_status_check', sql.raw("status IN ('draft', 'submitted', 'closed', 'cancelled')"))
      .execute();

    await db.schema.createTable('quotations').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('rfq_id', 'uuid', (c) => c.notNull())
      .addColumn('buyer_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('valid_until', 'timestamptz')
      .addColumn('terms', 'text')
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('total_rial', 'bigint', (c) => c.notNull().defaultTo(0))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('issued_at', 'timestamptz')
      .addColumn('decided_at', 'timestamptz')
      .addColumn('decision_note', 'text')
      .addUniqueConstraint('quotations_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint('quotations_status_check', sql.raw("status IN ('draft', 'issued', 'accepted', 'rejected', 'expired')"))
      .execute();

    await db.schema.createTable('purchase_orders').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('supplier_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('source_quotation_id', 'uuid')
      .addColumn('source_rfq_id', 'uuid')
      .addColumn('expected_delivery_date', 'date')
      .addColumn('notes', 'text')
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('total_rial', 'bigint', (c) => c.notNull().defaultTo(0))
      .addColumn('version', 'integer', (c) => c.notNull().defaultTo(1))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('submitted_at', 'timestamptz')
      .addColumn('accepted_at', 'timestamptz')
      .addColumn('closed_at', 'timestamptz')
      .addColumn('reject_reason', 'text')
      .addColumn('cancel_reason', 'text')
      .addUniqueConstraint('purchase_orders_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint(
        'purchase_orders_status_check',
        sql.raw("status IN ('draft', 'submitted', 'accepted', 'in_progress', 'fulfilled', 'closed', 'rejected', 'cancelled')"),
      )
      .execute();

    await db.schema.createTable('purchase_order_receipts').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('purchase_order_id', 'uuid', (c) => c.notNull())
      .addColumn('receipt_id', 'text', (c) => c.notNull())
      .addColumn('line_id', 'text', (c) => c.notNull())
      .addColumn('sku_id', 'text', (c) => c.notNull())
      .addColumn('quantity', 'numeric', (c) => c.notNull())
      .addColumn('unit_price_rial', 'bigint', (c) => c.notNull())
      .addColumn('total_rial', 'bigint', (c) => c.notNull())
      .addColumn('received_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('notes', 'text')
      .addColumn('source_receipt_id', 'text')
      .execute();

    await db.schema.createTable('change_requests').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('purchase_order_id', 'uuid', (c) => c.notNull())
      .addColumn('reason', 'text', (c) => c.notNull())
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('pending'))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('decided_at', 'timestamptz')
      .addColumn('decision_note', 'text')
      .addCheckConstraint('change_requests_status_check', sql.raw("status IN ('pending', 'approved', 'rejected')"))
      .execute();

    await db.schema.createTable('sales_orders').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('buyer_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('source_purchase_order_id', 'text', (c) => c.notNull())
      .addColumn('source_quotation_id', 'uuid')
      .addColumn('source_rfq_id', 'uuid')
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('total_rial', 'bigint', (c) => c.notNull().defaultTo(0))
      .addColumn('version', 'integer', (c) => c.notNull().defaultTo(1))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('submitted_at', 'timestamptz')
      .addColumn('accepted_at', 'timestamptz')
      .addColumn('closed_at', 'timestamptz')
      .addColumn('reject_reason', 'text')
      .addColumn('cancel_reason', 'text')
      .addUniqueConstraint('sales_orders_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint(
        'sales_orders_status_check',
        sql.raw("status IN ('draft', 'submitted', 'accepted', 'in_progress', 'fulfilled', 'closed', 'rejected', 'cancelled')"),
      )
      .execute();

    await db.schema.createIndex('rfqs_org_idx').ifNotExists().on('rfqs').column('organization_id').execute();
    await db.schema.createIndex('quotations_rfq_idx').ifNotExists().on('quotations').column('rfq_id').execute();
    await db.schema.createIndex('purchase_orders_org_idx').ifNotExists().on('purchase_orders').column('organization_id').execute();
    await db.schema.createIndex('po_receipts_po_idx').ifNotExists().on('purchase_order_receipts').column('purchase_order_id').execute();
    await db.schema.createIndex('sales_orders_org_idx').ifNotExists().on('sales_orders').column('organization_id').execute();

    await enableOrgRls(db, 'rfqs');
    await enableOrgRls(db, 'quotations');
    await enableOrgRls(db, 'purchase_orders');
    await enableOrgRls(db, 'change_requests');
    await enableOrgRls(db, 'sales_orders');
    await enableChildRls(db, 'purchase_order_receipts', 'purchase_orders', 'id', 'purchase_order_id');
  },
};
