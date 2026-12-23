/** Immutable production cost snapshots with organization RLS. */
import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '048_production_costing',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('production_cost_snapshots').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey())
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('production_order_id', 'uuid', (c) => c.notNull().references('production_orders.id').onDelete('cascade'))
      .addColumn('method', 'text', (c) => c.notNull())
      .addColumn('lines', 'jsonb', (c) => c.notNull())
      .addColumn('totals_rial', 'jsonb', (c) => c.notNull())
      .addColumn('total_rial', 'bigint', (c) => c.notNull())
      .addColumn('actor_id', 'text', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull())
      .addCheckConstraint('production_cost_method_check', sql.raw("method IN ('weighted_average', 'specific_identification')"))
      .addCheckConstraint('production_cost_total_positive', sql.raw('total_rial > 0'))
      .execute();
    await sql`CREATE INDEX IF NOT EXISTS production_cost_order_idx ON production_cost_snapshots (organization_id, production_order_id, created_at)`.execute(db);
    await enableOrgRls(db, 'production_cost_snapshots');
    await sql`CREATE OR REPLACE FUNCTION reject_production_cost_snapshot_mutation() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN
        RAISE EXCEPTION 'production cost snapshots are append-only';
      END $$`.execute(db);
    await sql`DROP TRIGGER IF EXISTS production_cost_snapshot_immutable ON production_cost_snapshots`.execute(db);
    await sql`CREATE TRIGGER production_cost_snapshot_immutable
      BEFORE UPDATE OR DELETE ON production_cost_snapshots
      FOR EACH ROW EXECUTE FUNCTION reject_production_cost_snapshot_mutation()`.execute(db);
  },
};
