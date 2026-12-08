/**
 * @jip/database — product_compliance_data و public_listings کاتالوگ.
 *
 * DATA_MODEL §6: شناسه انطباق هر SKU (نشان استاندارد/ارجاع عیارسنجی/سند
 * گواهی) + آگهی‌های عمومی انتشار (visibility/قیمت نمایشی/consent مالک).
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '028_catalog_compliance_listings',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('product_compliance_data').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('sku_id', 'text', (c) => c.notNull())
      .addColumn('manufacturer_code', 'text', (c) => c.notNull())
      .addColumn('standard_mark', 'text')
      .addColumn('assay_reference', 'text')
      .addColumn('certificate_document_id', 'uuid')
      .addColumn('verified_source', 'text')
      .addColumn('verified_at', 'timestamptz')
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addCheckConstraint(
        'product_compliance_status_check',
        sql.raw("status IN ('draft', 'verified', 'rejected')"),
      )
      .addUniqueConstraint('product_compliance_sku_unique', ['organization_id', 'sku_id'])
      .execute();
    await db.schema.createIndex('product_compliance_org_idx').ifNotExists().on('product_compliance_data').column('organization_id').execute();
    await enableOrgRls(db, 'product_compliance_data');

    await db.schema.createTable('public_listings').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('sku_id', 'text', (c) => c.notNull())
      .addColumn('visibility', 'text', (c) => c.notNull().defaultTo('private'))
      .addColumn('published_at', 'timestamptz')
      .addColumn('unpublished_at', 'timestamptz')
      .addColumn('public_description', 'text')
      .addColumn('display_price_snapshot_id', 'uuid')
      .addColumn('stock_visibility', 'text', (c) => c.notNull().defaultTo('hide'))
      .addColumn('contact_mode', 'text', (c) => c.notNull().defaultTo('inquiry'))
      .addColumn('consent_given_by', 'uuid')
      .addColumn('consent_given_at', 'timestamptz')
      .addCheckConstraint(
        'public_listings_visibility_check',
        sql.raw("visibility IN ('private', 'unlisted', 'public')"),
      )
      .addUniqueConstraint('public_listings_org_sku_unique', ['organization_id', 'sku_id'])
      .execute();
    await db.schema.createIndex('public_listings_org_idx').ifNotExists().on('public_listings').column('organization_id').execute();
    await enableOrgRls(db, 'public_listings');
  },
};
