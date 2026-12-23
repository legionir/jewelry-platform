/**
 * @jip/database — procurement: هم‌راستایی ستون‌ها و دسترسی طرفین تجاری.
 *
 * 1) `sales_orders` ستون‌های `expected_delivery_date` و `notes` و
 *    `purchase_orders` ستون‌های `received_quantity`/`returned_quantity` دامنه را نداشتند.
 * 2) سیاست `tenant_isolation` فقط سازمان مالک ردیف را می‌دید، در حالی که
 *    سندهای تجاری (RFQ، پیش‌فاکتور، سفارش خرید/فروش) برای طرف مقابل
 *    (تأمین‌کننده/خریدار) هم ارسال می‌شوند و باید در محیط چندسازمانی قابل
 *    خواندن/به‌روزرسانی باشند. سیاست‌های permissive زیر فقط برای طرف مقابل
 *    همان ردیف مجوز می‌دهند؛ `tenant_isolation` دست‌نخورده می‌ماند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { CURRENT_ORG } from './rls.ts';
import type { Migration } from './runner.ts';

async function addPartyPolicy(
  db: Kysely<Database>,
  table: string,
  column: string,
): Promise<void> {
  await sql.raw('DROP POLICY IF EXISTS procurement_party_access ON ' + table).execute(db);
  await sql.raw(
    'CREATE POLICY procurement_party_access ON ' + table +
    ' USING (' + column + ' = ' + CURRENT_ORG + ')' +
    ' WITH CHECK (' + column + ' = ' + CURRENT_ORG + ')',
  ).execute(db);
}

export const migration: Migration = {
  name: '038_procurement_alignment',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.alterTable('sales_orders')
      .addColumn('expected_delivery_date', 'date')
      .addColumn('notes', 'text')
      .execute();
    await db.schema.alterTable('purchase_orders')
      .addColumn('received_quantity', 'numeric', (c) => c.notNull().defaultTo('0'))
      .addColumn('returned_quantity', 'numeric', (c) => c.notNull().defaultTo('0'))
      .execute();
    await addPartyPolicy(db, 'rfqs', 'source_organization_id');
    await addPartyPolicy(db, 'quotations', 'buyer_organization_id');
    await addPartyPolicy(db, 'purchase_orders', 'supplier_organization_id');
    await addPartyPolicy(db, 'sales_orders', 'buyer_organization_id');
    await sql.raw('DROP POLICY IF EXISTS procurement_party_access ON purchase_order_receipts').execute(db);
    await sql.raw(
      'CREATE POLICY procurement_party_access ON purchase_order_receipts' +
      ' USING (EXISTS (SELECT 1 FROM purchase_orders po WHERE po.id = purchase_order_receipts.purchase_order_id' +
      ' AND (po.supplier_organization_id = ' + CURRENT_ORG + ' OR po.organization_id = ' + CURRENT_ORG + ')))' +
      ' WITH CHECK (EXISTS (SELECT 1 FROM purchase_orders po WHERE po.id = purchase_order_receipts.purchase_order_id' +
      ' AND (po.supplier_organization_id = ' + CURRENT_ORG + ' OR po.organization_id = ' + CURRENT_ORG + ')))',
    ).execute(db);
  },
};
