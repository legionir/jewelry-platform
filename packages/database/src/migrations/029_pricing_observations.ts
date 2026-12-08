/**
 * @jip/database — rate_observations قیمت‌گذاری (نرخ‌های بازار/دستی).
 *
 * DATA_MODEL §7: organization_id nullable برای نرخ عمومی؛ metal_code،
 * مبنای عیار، مبلغ numeric (بدون float)، پنجره اعتبار، تأییدکننده و وضعیت.
 * نرخ عمومی (org null) فقط از service role خوانده می‌شود (RLS fail-closed).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '029_pricing_observations',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('rate_observations').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid')
      .addColumn('metal_code', 'text', (c) => c.notNull())
      .addColumn('fineness_basis', 'integer', (c) => c.notNull())
      .addColumn('price_per_gram_rial', 'numeric', (c) => c.notNull())
      .addColumn('source_code', 'text', (c) => c.notNull())
      .addColumn('observed_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('valid_from', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('valid_until', 'timestamptz')
      .addColumn('approved_by', 'uuid')
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('pending'))
      .addCheckConstraint(
        'rate_observations_status_check',
        sql.raw("status IN ('pending', 'approved', 'rejected', 'expired')"),
      )
      .execute();
    await db.schema.createIndex('rate_observations_org_idx').ifNotExists().on('rate_observations').column('organization_id').execute();
    await db.schema.createIndex('rate_observations_metal_idx').ifNotExists().on('rate_observations').column('metal_code').execute();
    await enableOrgRls(db, 'rate_observations');
    // ردیف‌های عمومی (organization_id تهی) فقط خواندنی‌اند و درج آن‌ها با service role
    // انجام می‌شود؛ policy دوم خواندن آن‌ها را برای همه مجاز می‌کند بی‌آنکه داده
    // سازمانی نشت کند (ردیف سازمانی همچنان fail-closed است).
    await sql.raw('DROP POLICY IF EXISTS rate_observations_public_read ON rate_observations').execute(db);
    await sql.raw(
      'CREATE POLICY rate_observations_public_read ON rate_observations' +
      ' FOR SELECT USING (organization_id IS NULL)',
    ).execute(db);
    // ستون مبنای نرخ روی snapshot (DATA_MODEL section 7).
    await db.schema.alterTable('price_snapshots')
      .addColumn('rate_observation_id', 'uuid')
      .execute();
  },
};
