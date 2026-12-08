/**
 * @jip/database — جداول pricing (لیست قیمت/versioned rule/snapshot).
 *
 * قیمت‌ها string decimal (NUMERIC)؛ ruleها versioned با بازه اثر؛ snapshotها
 * immutable هستند (قیمت لحظه سند از snapshot خوانده می‌شود، نه از rule زنده).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '014_pricing',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('price_lists').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('customer_organization_id', 'uuid')
      .addColumn('is_active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('version', 'integer', (c) => c.notNull().defaultTo(1))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('price_lists_org_code_unique', ['organization_id', 'code'])
      .execute();

    await db.schema.createTable('pricing_rules').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('price_list_id', 'uuid', (c) => c.notNull())
      .addColumn('sku_id', 'text', (c) => c.notNull())
      .addColumn('unit_price_rial', 'numeric', (c) => c.notNull())
      .addColumn('effective_from', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('effective_to', 'timestamptz')
      .addColumn('rule_version', 'integer', (c) => c.notNull().defaultTo(1))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createTable('price_snapshots').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('price_list_id', 'uuid', (c) => c.notNull())
      .addColumn('rule_id', 'uuid', (c) => c.notNull())
      .addColumn('rule_version', 'integer', (c) => c.notNull())
      .addColumn('sku_id', 'text', (c) => c.notNull())
      .addColumn('unit_price_rial', 'numeric', (c) => c.notNull())
      .addColumn('snapshot_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createIndex('pricing_rules_list_idx').ifNotExists().on('pricing_rules').column('price_list_id').execute();
    await db.schema.createIndex('price_snapshots_list_idx').ifNotExists().on('price_snapshots').column('price_list_id').execute();

    await enableOrgRls(db, 'price_lists');
    await enableOrgRls(db, 'pricing_rules');
    await enableOrgRls(db, 'price_snapshots');
  },
};
