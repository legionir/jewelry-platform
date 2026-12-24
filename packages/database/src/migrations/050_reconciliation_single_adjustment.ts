/** یکتا بودن adjustment به‌ازای هر شمارش تطبیق در هر سازمان (جلوگیری از تعدیل دوبارهٔ یک مغایرت). */
import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '050_reconciliation_single_adjustment',
  async up(db: Kysely<Database>): Promise<void> {
    await sql`CREATE UNIQUE INDEX reconciliation_adjustments_org_count_unique
      ON reconciliation_adjustments (organization_id, count_id)`.execute(db);
  },
};
