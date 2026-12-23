/**
 * @jip/database — واحد کار اتمیک بین‌دامنه‌ای و تسویه‌نامه (settlement).
 *
 * - `atomic_postings`: دفتر idempotency برای ثبت‌های اتمیک چند-Contextی
 *   (سند مالی + دفتر کل طلا + موجودی + outbox). هر ردیف با
 *   (organization_id, idempotency_key) یکتاست؛ اجرای هم‌زمان با
 *   `SELECT ... FOR UPDATE` روی همین ردیف سریال می‌شود و نتیجهٔ ذخیره‌شده
 *   برای تکرار درخواست بازگردانده می‌شود.
 * - `settlements`: سربرگ تسویه‌نامهٔ طرف‌حساب (روش نقد/بانک/طلا) که سند
 *   حسابداری و حرکت فلز/موجودی آن در همان تراکنش اتمیک ثبت می‌شود.
 *
 * هر دو جدول tenant-scoped با RLS اجباری‌اند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '046_atomic_settlement',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema
      .createTable('atomic_postings')
      .ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('idempotency_key', 'text', (c) => c.notNull())
      .addColumn('kind', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('in_progress'))
      .addColumn('result', 'jsonb')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('completed_at', 'timestamptz')
      .addUniqueConstraint('atomic_postings_org_key_unique', ['organization_id', 'idempotency_key'])
      .addCheckConstraint('atomic_postings_status_check', sql.raw("status IN ('in_progress', 'completed')"))
      .execute();

    await db.schema
      .createTable('settlements')
      .ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('number', 'text', (c) => c.notNull())
      .addColumn('party_id', 'text', (c) => c.notNull())
      .addColumn('date', 'date', (c) => c.notNull())
      .addColumn('method', 'text', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('description', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('metal_movement_id', 'uuid')
      .addColumn('stock_movement_id', 'uuid')
      .addColumn('posted_by', 'text', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('settlements_org_number_unique', ['organization_id', 'number'])
      .addCheckConstraint('settlements_method_check', sql.raw("method IN ('cash', 'bank', 'gold')"))
      .addCheckConstraint('settlements_amount_positive', sql.raw('amount_rial > 0'))
      .execute();

    await enableOrgRls(db, 'atomic_postings');
    await enableOrgRls(db, 'settlements');
  },
};
