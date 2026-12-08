/**
 * @jip/database — جداول keifi (قالب معامله/معامله/تحویل/تراکنش POS/تعمیر).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '015_keifi',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('trade_templates').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('title', 'text', (c) => c.notNull())
      .addColumn('fields', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('trade_templates_org_code_unique', ['organization_id', 'code'])
      .execute();

    await db.schema.createTable('trades').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('template_id', 'uuid', (c) => c.notNull())
      .addColumn('title', 'text', (c) => c.notNull())
      .addColumn('declared_weight_g', 'numeric', (c) => c.notNull())
      .addColumn('declared_fineness', 'integer', (c) => c.notNull())
      .addColumn('confirmed_weight_g', 'numeric')
      .addColumn('confirmed_fineness', 'integer')
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('dispute_reason', 'text')
      .addColumn('created_by_user_id', 'uuid', (c) => c.notNull())
      .addColumn('counterparty_user_id', 'uuid')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint(
        'trades_status_check',
        sql.raw("status IN ('draft', 'delivered', 'disputed', 'confirmed', 'cancelled')"),
      )
      .execute();

    await db.schema.createTable('deliveries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('trade_id', 'uuid', (c) => c.notNull())
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('fineness', 'integer', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull())
      .addColumn('delivered_by_user_id', 'uuid', (c) => c.notNull())
      .addColumn('confirmed_by_user_id', 'uuid')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('confirmed_at', 'timestamptz')
      .addCheckConstraint('deliveries_status_check', sql.raw("status IN ('pending', 'confirmed', 'rejected')"))
      .execute();

    await db.schema.createTable('pos_transactions').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('type', 'text', (c) => c.notNull())
      .addColumn('total_amount', 'numeric', (c) => c.notNull())
      .addColumn('rate_snapshot', 'numeric', (c) => c.notNull())
      .addColumn('reference_document_id', 'uuid')
      .addColumn('items', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('created_by_user_id', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('pos_transactions_type_check', sql.raw("type IN ('sale', 'return', 'conversion')"))
      .execute();

    await db.schema.createTable('repair_orders').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('kind', 'text', (c) => c.notNull())
      .addColumn('title', 'text', (c) => c.notNull())
      .addColumn('description', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('fineness', 'integer', (c) => c.notNull())
      .addColumn('estimated_cost', 'numeric', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('received'))
      .addColumn('customer_id', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint(
        'repair_orders_status_check',
        sql.raw("status IN ('received', 'in_progress', 'ready', 'delivered', 'cancelled')"),
      )
      .addCheckConstraint('repair_orders_kind_check', sql.raw("kind IN ('repair', 'custom')"))
      .execute();

    await db.schema.createIndex('trades_org_idx').ifNotExists().on('trades').column('organization_id').execute();
    await db.schema.createIndex('deliveries_trade_idx').ifNotExists().on('deliveries').column('trade_id').execute();
    await db.schema.createIndex('pos_transactions_org_idx').ifNotExists().on('pos_transactions').column('organization_id').execute();

    await enableOrgRls(db, 'trade_templates');
    await enableOrgRls(db, 'trades');
    await enableOrgRls(db, 'deliveries');
    await enableOrgRls(db, 'pos_transactions');
    await enableOrgRls(db, 'repair_orders');
  },
};
