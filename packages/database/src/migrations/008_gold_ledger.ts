/**
 * @jip/database — جداول gold-ledger (حساب فلز + دفتر حرکات append-only).
 *
 * وزن NUMERIC(20,6) به‌صورت string؛ عیار integer بر مبنای 1000.
 * دفتر فقط insert می‌شود (بدون update/delete)؛ اصلاح فقط با reversal.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '008_gold_ledger',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('metal_accounts').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('metal', 'text', (c) => c.notNull())
      .addColumn('fineness', 'integer', (c) => c.notNull())
      .addColumn('is_active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('metal_accounts_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint('metal_accounts_metal_check', sql.raw("metal IN ('gold', 'silver', 'platinum')"))
      .execute();

    await db.schema.createTable('metal_movements').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('account_id', 'uuid', (c) => c.notNull())
      .addColumn('direction', 'text', (c) => c.notNull())
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('fineness', 'integer', (c) => c.notNull())
      .addColumn('fine_gold_equivalent_g', 'numeric', (c) => c.notNull())
      .addColumn('reason', 'text', (c) => c.notNull())
      .addColumn('reference_type', 'text', (c) => c.notNull())
      .addColumn('reference_id', 'uuid')
      .addColumn('reversal_of_id', 'uuid')
      .addColumn('posted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('posted_by', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('metal_movements_direction_check', sql.raw("direction IN ('debit', 'credit')"))
      .addCheckConstraint(
        'metal_movements_reason_check',
        sql.raw("reason IN ('purchase', 'sale', 'production_issue', 'production_return', 'transfer_in', 'transfer_out', 'adjustment', 'opening', 'reversal')"),
      )
      .addCheckConstraint(
        'metal_movements_reference_check',
        sql.raw("reference_type IN ('invoice', 'order', 'work_order', 'transfer', 'adjustment', 'manual')"),
      )
      .execute();

    await db.schema.createIndex('metal_accounts_org_idx').ifNotExists().on('metal_accounts').column('organization_id').execute();
    await db.schema.createIndex('metal_movements_org_idx').ifNotExists().on('metal_movements').column('organization_id').execute();
    await db.schema.createIndex('metal_movements_account_idx').ifNotExists().on('metal_movements').column('account_id').execute();

    await enableOrgRls(db, 'metal_accounts');
    await enableOrgRls(db, 'metal_movements');
  },
};
