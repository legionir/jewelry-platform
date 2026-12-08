/**
 * @jip/database — جداول compliance (rulebook نسخه‌دار + فاکتور + اقلام).
 *
 * نسخه‌ها immutable‌اند؛ فعال‌سازی فقط effective_from می‌نویسد (همان
 * قراردادی که domain/rulebook تحمیل می‌کند).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls, enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '022_compliance',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('rulebook_versions').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('version', 'integer', (c) => c.notNull())
      .addColumn('content', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('effective_from', 'timestamptz')
      .addColumn('created_by_user_id', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('rulebook_versions_org_code_version_unique', ['organization_id', 'code', 'version'])
      .addCheckConstraint('rulebook_versions_status_check', sql.raw("status IN ('draft', 'active', 'superseded')"))
      .execute();

    await db.schema.createTable('compliance_invoices').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('invoice_number', 'text')
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('total_amount', 'numeric', (c) => c.notNull())
      .addColumn('created_by_user_id', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('issued_at', 'timestamptz')
      .addCheckConstraint('compliance_invoices_status_check', sql.raw("status IN ('draft', 'issued')"))
      .execute();

    await db.schema.createTable('compliance_invoice_items').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('invoice_id', 'uuid', (c) => c.notNull())
      .addColumn('sku_id', 'text', (c) => c.notNull())
      .addColumn('weight_g', 'numeric', (c) => c.notNull())
      .addColumn('fineness', 'integer', (c) => c.notNull())
      .addColumn('rate_snapshot', 'numeric', (c) => c.notNull())
      .addColumn('wage_amount', 'numeric', (c) => c.notNull())
      .addColumn('tax_amount', 'numeric', (c) => c.notNull())
      .addColumn('line_total', 'numeric', (c) => c.notNull())
      .execute();

    await db.schema.createIndex('rulebook_versions_org_code_idx').ifNotExists().on('rulebook_versions').columns(['organization_id', 'code']).execute();
    await db.schema.createIndex('compliance_invoices_org_idx').ifNotExists().on('compliance_invoices').column('organization_id').execute();
    await db.schema.createIndex('compliance_invoice_items_invoice_idx').ifNotExists().on('compliance_invoice_items').column('invoice_id').execute();

    await enableOrgRls(db, 'rulebook_versions');
    await enableOrgRls(db, 'compliance_invoices');
    await enableChildRls(db, 'compliance_invoice_items', 'compliance_invoices', 'id', 'invoice_id');
  },
};
