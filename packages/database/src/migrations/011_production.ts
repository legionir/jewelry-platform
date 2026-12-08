/**
 * @jip/database — جداول production (سفارش/BOM/routing/work-order/job-ticket/
 * مواد/استادکار/QC/رسید + حسابرسی).
 *
 * نسخه‌های BOM/routing و snapshot خطوط immutable هستند؛ نسخه‌بندی با ستون
 * version و بازه valid_from/valid_to. آرایه‌های توکار (components/operations/
 * lines/rates/skills) jsonb چون snapshot نسخه‌اند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '011_production',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('production_orders').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('product_id', 'text', (c) => c.notNull())
      .addColumn('quantity', 'numeric', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('requested_date', 'date', (c) => c.notNull())
      .addColumn('promised_date', 'date')
      .addColumn('priority', 'text', (c) => c.notNull().defaultTo('normal'))
      .addColumn('notes', 'text')
      .addColumn('bom_version_id', 'uuid')
      .addColumn('routing_version_id', 'uuid')
      .addColumn('released_at', 'timestamptz')
      .addColumn('closed_at', 'timestamptz')
      .addColumn('cancel_reason', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('production_orders_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint(
        'production_orders_status_check',
        sql.raw("status IN ('draft', 'released', 'in_progress', 'completed', 'closed', 'cancelled')"),
      )
      .addCheckConstraint('production_orders_priority_check', sql.raw("priority IN ('low', 'normal', 'high', 'urgent')"))
      .execute();

    await db.schema.createTable('boms').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('product_id', 'text', (c) => c.notNull())
      .addColumn('version', 'integer', (c) => c.notNull())
      .addColumn('components', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('valid_from', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('valid_to', 'timestamptz')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('created_by', 'uuid', (c) => c.notNull())
      .addUniqueConstraint('boms_product_version_unique', ['organization_id', 'product_id', 'version'])
      .execute();

    await db.schema.createTable('routings').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('product_id', 'text', (c) => c.notNull())
      .addColumn('version', 'integer', (c) => c.notNull())
      .addColumn('operations', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('valid_from', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('valid_to', 'timestamptz')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('created_by', 'uuid', (c) => c.notNull())
      .addUniqueConstraint('routings_product_version_unique', ['organization_id', 'product_id', 'version'])
      .execute();

    await db.schema.createTable('work_orders').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('production_order_id', 'uuid', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('operations', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('cancel_reason', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('work_orders_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint(
        'work_orders_status_check',
        sql.raw("status IN ('draft', 'released', 'in_progress', 'completed', 'cancelled')"),
      )
      .execute();

    await db.schema.createTable('job_tickets').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('work_order_id', 'uuid', (c) => c.notNull())
      .addColumn('production_order_id', 'uuid', (c) => c.notNull())
      .addColumn('karigar_id', 'uuid', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('open'))
      .addColumn('lines', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('closed_at', 'timestamptz')
      .addColumn('close_reason', 'text')
      .addColumn('cancel_reason', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('job_tickets_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint('job_tickets_status_check', sql.raw("status IN ('open', 'closed', 'cancelled')"))
      .execute();

    await db.schema.createTable('material_transactions').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('job_ticket_id', 'uuid', (c) => c.notNull())
      .addColumn('line_id', 'text', (c) => c.notNull())
      .addColumn('material_id', 'text', (c) => c.notNull())
      .addColumn('type', 'text', (c) => c.notNull())
      .addColumn('quantity', 'numeric', (c) => c.notNull())
      .addColumn('actor_id', 'uuid', (c) => c.notNull())
      .addColumn('occurred_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('idempotency_key', 'text', (c) => c.notNull())
      .addUniqueConstraint('material_transactions_idem_unique', ['organization_id', 'idempotency_key'])
      .addCheckConstraint('material_transactions_type_check', sql.raw("type IN ('consumption', 'scrap')"))
      .execute();

    await db.schema.createTable('karigars').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('type', 'text', (c) => c.notNull())
      .addColumn('phone', 'text')
      .addColumn('skills', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('rates', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('karigars_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint('karigars_type_check', sql.raw("type IN ('karigar', 'contractor')"))
      .execute();

    await db.schema.createTable('qc_records').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('work_order_id', 'uuid', (c) => c.notNull())
      .addColumn('quantity', 'numeric', (c) => c.notNull())
      .addColumn('disposition', 'text', (c) => c.notNull())
      .addColumn('notes', 'text')
      .addColumn('inspected_by', 'uuid', (c) => c.notNull())
      .addColumn('inspected_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('qc_records_disposition_check', sql.raw("disposition IN ('accepted', 'rejected')"))
      .execute();

    await db.schema.createTable('finished_goods_receipts').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('work_order_id', 'uuid', (c) => c.notNull())
      .addColumn('qc_record_id', 'uuid', (c) => c.notNull())
      .addColumn('quantity', 'numeric', (c) => c.notNull())
      .addColumn('posted_by', 'uuid', (c) => c.notNull())
      .addColumn('posted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('idempotency_key', 'text')
      .execute();

    await db.schema.createTable('production_audit_entries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('action', 'text', (c) => c.notNull())
      .addColumn('entity_type', 'text', (c) => c.notNull())
      .addColumn('entity_id', 'text', (c) => c.notNull())
      .addColumn('actor_id', 'uuid', (c) => c.notNull())
      .addColumn('occurred_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('details', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('previous_hash', 'text')
      .addColumn('hash', 'text', (c) => c.notNull())
      .execute();

    await db.schema.createIndex('production_orders_org_idx').ifNotExists().on('production_orders').column('organization_id').execute();
    await db.schema.createIndex('work_orders_order_idx').ifNotExists().on('work_orders').column('production_order_id').execute();
    await db.schema.createIndex('job_tickets_wo_idx').ifNotExists().on('job_tickets').column('work_order_id').execute();
    await db.schema.createIndex('material_transactions_ticket_idx').ifNotExists().on('material_transactions').column('job_ticket_id').execute();

    await enableOrgRls(db, 'production_orders');
    await enableOrgRls(db, 'boms');
    await enableOrgRls(db, 'routings');
    await enableOrgRls(db, 'work_orders');
    await enableOrgRls(db, 'job_tickets');
    await enableOrgRls(db, 'material_transactions');
    await enableOrgRls(db, 'karigars');
    await enableOrgRls(db, 'qc_records');
    await enableOrgRls(db, 'finished_goods_receipts');
    await enableOrgRls(db, 'production_audit_entries');
  },
};
