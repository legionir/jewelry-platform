/**
 * @jip/database — جداول inventory (انبار/موقعیت/لات/رزرو/حرکات).
 *
 * وزن‌ها NUMERIC(20,6). حرکات انبار append-only با reversal_of_id.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls, enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '009_inventory',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('warehouses').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('is_active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('warehouses_org_code_unique', ['organization_id', 'code'])
      .execute();

    await db.schema.createTable('locations').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('warehouse_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('locations_warehouse_code_unique', ['warehouse_id', 'code'])
      .execute();

    await db.schema.createTable('lots').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('source_type', 'text', (c) => c.notNull())
      .addColumn('source_id', 'uuid', (c) => c.notNull())
      .addColumn('location_id', 'uuid', (c) => c.notNull())
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('fineness', 'integer', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('lots_source_check', sql.raw("source_type IN ('sku', 'metal_account')"))
      .execute();

    await db.schema.createTable('reservations').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('lot_id', 'uuid', (c) => c.notNull())
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('reference_type', 'text', (c) => c.notNull())
      .addColumn('reference_id', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('active'))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('reservations_status_check', sql.raw("status IN ('active', 'released', 'consumed')"))
      .addCheckConstraint(
        'reservations_reference_check',
        sql.raw("reference_type IN ('sales_order', 'production_order', 'transfer', 'manual')"),
      )
      .execute();

    await db.schema.createTable('stock_movements').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('lot_id', 'uuid', (c) => c.notNull())
      .addColumn('location_id', 'uuid', (c) => c.notNull())
      .addColumn('direction', 'text', (c) => c.notNull())
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('reason', 'text', (c) => c.notNull())
      .addColumn('reference_type', 'text', (c) => c.notNull())
      .addColumn('reference_id', 'text', (c) => c.notNull())
      .addColumn('reversal_of_id', 'uuid')
      .addColumn('posted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('posted_by', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('stock_movements_direction_check', sql.raw("direction IN ('in', 'out')"))
      .addCheckConstraint(
        'stock_movements_reason_check',
        sql.raw("reason IN ('transfer', 'issue', 'return', 'adjustment', 'reversal')"),
      )
      .addCheckConstraint(
        'stock_movements_reference_check',
        sql.raw("reference_type IN ('sales_order', 'purchase_order', 'production_order', 'work_order', 'transfer', 'reservation', 'manual')"),
      )
      .execute();

    await db.schema.createIndex('locations_warehouse_idx').ifNotExists().on('locations').column('warehouse_id').execute();
    await db.schema.createIndex('lots_org_idx').ifNotExists().on('lots').column('organization_id').execute();
    await db.schema.createIndex('lots_location_idx').ifNotExists().on('lots').column('location_id').execute();
    await db.schema.createIndex('reservations_org_idx').ifNotExists().on('reservations').column('organization_id').execute();
    await db.schema.createIndex('reservations_lot_idx').ifNotExists().on('reservations').column('lot_id').execute();
    await db.schema.createIndex('stock_movements_org_idx').ifNotExists().on('stock_movements').column('organization_id').execute();
    await db.schema.createIndex('stock_movements_lot_idx').ifNotExists().on('stock_movements').column('lot_id').execute();

    await enableOrgRls(db, 'warehouses');
    await enableChildRls(db, 'locations', 'warehouses', 'id', 'warehouse_id');
    await enableOrgRls(db, 'lots');
    await enableOrgRls(db, 'reservations');
    await enableOrgRls(db, 'stock_movements');
  },
};
