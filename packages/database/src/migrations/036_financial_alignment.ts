/**
 * @jip/database — هم‌راستایی جدول‌های financial-accounting با قرارداد دامنه.
 *
 * - ستون‌های بازیگر (posted_by, closed_by, counted_by, witnessed_by,
 *   approved_by, actor_id, reviewer_id, audit_entry_id) در API رشتهٔ آزاد
 *   (حداکثر ۱۲۸ نویسه) هستند؛ به text تغییر می‌کنند تا شناسه‌های غیر-UUID
 *   (مثل `system` یا `user-1`) در Postgres رد نشوند.
 * - ستون‌های گمشدهٔ دامنه: reopen_* در fiscal_periods، و location/method/
 *   difference_rial/note در reconciliation_counts.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '036_financial_alignment',
  async up(db: Kysely<Database>): Promise<void> {
    const asText = [
      ['journal_entries', 'posted_by'],
      ['fiscal_periods', 'closed_by'],
      ['reconciliation_counts', 'counted_by'],
      ['reconciliation_counts', 'witnessed_by'],
      ['reconciliation_adjustments', 'approved_by'],
      ['journal_reviews', 'reviewer_id'],
      ['journal_reviews', 'audit_entry_id'],
      ['fa_audit_entries', 'actor_id'],
    ] as const;
    for (const [table, column] of asText) {
      await db.schema.alterTable(table)
        .alterColumn(column, (c) => c.setDataType('text'))
        .execute();
    }
    await db.schema.alterTable('fiscal_periods')
      .addColumn('reopen_reason', 'text')
      .addColumn('reopened_at', 'timestamptz')
      .addColumn('reopened_by', 'text')
      .execute();
    await db.schema.alterTable('reconciliation_counts')
      .addColumn('location', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('method', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('difference_rial', 'bigint', (c) => c.notNull().defaultTo(0))
      .addColumn('note', 'text')
      .execute();
  },
};
