/**
 * @jip/database — شناسه‌های طرف حساب در financial-accounting.
 *
 * قرارداد API `partyId` را رشتهٔ آزاد (حداکثر ۱۲۸ نویسه) می‌پذیرد، پس ستون‌های
 * uuid در Postgres برای مقادیر غیر-UUID (یا شناسه‌های یکپارچه‌سازی) خطای ۵۰۰
 * می‌دادند. به text تغییر می‌کنند. `accounts.parent_account_id` هم در قرارداد
 * رشتهٔ آزاد است.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '037_financial_party_text',
  async up(db: Kysely<Database>): Promise<void> {
    const columns = [
      ['journal_lines', 'party_id'],
      ['party_ledger_entries', 'party_id'],
      ['fa_receipts', 'party_id'],
      ['fa_payments', 'party_id'],
      ['accounts', 'parent_account_id'],
    ] as const;
    for (const [table, column] of columns) {
      await db.schema.alterTable(table)
        .alterColumn(column, (c) => c.setDataType('text'))
        .execute();
    }
  },
};
