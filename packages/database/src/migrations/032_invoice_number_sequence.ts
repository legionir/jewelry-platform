/**
 * @jip/database — migration فاز: توالی سراسری شماره فاکتور (billing).
 *
 * پیش از این شماره فاکتور از `count(invoices سازمان) + 1` ساخته می‌شد که با
 * هم‌زمانی یا وجود فاکتور در سازمان دیگر به نقض قید یکتایی
 * `invoices_number_unique` منجر می‌شد. این migration یک sequence می‌سازد و
 * آن را بعد از بیشترین شماره موجود قرار می‌دهد تا شماره‌های قبلی تکرار نشوند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '032_invoice_number_sequence',
  async up(db: Kysely<Database>): Promise<void> {
    await sql`CREATE SEQUENCE IF NOT EXISTS invoice_number_seq AS bigint START WITH 1`.execute(db);
    await sql`
      SELECT setval(
        'invoice_number_seq',
        COALESCE(
          (SELECT MAX(SUBSTRING(number FROM '^INV-[0-9]{4}-([0-9]{4})$')::int)
             FROM invoices
            WHERE number ~ '^INV-[0-9]{4}-[0-9]{4}$'),
          0
        ) + 1,
        false
      )
    `.execute(db);
  },
};
