/** Gold ledger idempotency and non-negative posted balance enforcement. */
import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '049_gold_ledger_safety',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.alterTable('metal_movements')
      .addColumn('idempotency_key', 'text')
      .execute();
    await sql`CREATE UNIQUE INDEX metal_movements_org_account_key_unique
      ON metal_movements (organization_id, account_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL`.execute(db);
    await sql`CREATE OR REPLACE FUNCTION enforce_nonnegative_metal_balance()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE current_balance numeric;
      BEGIN
        PERFORM id FROM metal_accounts
          WHERE id = NEW.account_id AND organization_id = NEW.organization_id
          FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'METAL_ACCOUNT_NOT_FOUND' USING ERRCODE = '23503';
        END IF;

        SELECT COALESCE(SUM(
          CASE WHEN direction = 'debit' THEN weight_g ELSE -weight_g END
        ), 0)
        INTO current_balance
        FROM metal_movements
        WHERE organization_id = NEW.organization_id AND account_id = NEW.account_id;

        IF current_balance + (CASE WHEN NEW.direction = 'debit'
          THEN NEW.weight_g ELSE -NEW.weight_g END) < 0 THEN
          RAISE EXCEPTION 'INSUFFICIENT_METAL_BALANCE' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END; $$;`.execute(db);
    await sql`DROP TRIGGER IF EXISTS metal_movements_balance_guard ON metal_movements`.execute(db);
    await sql`CREATE TRIGGER metal_movements_balance_guard
      BEFORE INSERT ON metal_movements
      FOR EACH ROW EXECUTE FUNCTION enforce_nonnegative_metal_balance()`.execute(db);
  },
};
