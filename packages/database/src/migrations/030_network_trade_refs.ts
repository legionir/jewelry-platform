/**
 * @jip/database — trade_references شبکه (ارجاع و وضعیت تطبیق تجاری).
 *
 * DATA_MODEL §5: فقط ارجاع و وضعیت تطبیق؛ دفتر مالی مشترک نیست.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '030_network_trade_refs',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('trade_references').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('seller_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('buyer_organization_id', 'uuid', (c) => c.notNull())
      .addColumn('source_document_type', 'text', (c) => c.notNull())
      .addColumn('source_document_id', 'text', (c) => c.notNull())
      .addColumn('counter_document_ref', 'text')
      .addColumn('correlation_id', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('pending'))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint(
        'trade_references_status_check',
        sql.raw("status IN ('pending', 'matched', 'disputed', 'closed')"),
      )
      .execute();
    await db.schema.createIndex('trade_references_org_idx').ifNotExists().on('trade_references').column('organization_id').execute();
    await db.schema.createIndex('trade_references_corr_idx').ifNotExists().on('trade_references').column('correlation_id').execute();
    await enableOrgRls(db, 'trade_references');
  },
};
