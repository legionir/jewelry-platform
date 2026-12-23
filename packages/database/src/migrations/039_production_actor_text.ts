/**
 * @jip/database — production: ستون‌های بازیگر/ارجاع آزاد به text.
 *
 * مسیرهای تولید `actorId` را از هدر می‌خوانند و در نبود هویت `'system'`
 * می‌گذارند؛ اسکیمای ورودی هم `createdBy`/`inspectedBy`/`karigarId` را رشتهٔ
 * آزاد می‌پذیرد. ستون‌های uuid در Postgres این مقادیر را رد می‌کردند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '039_production_actor_text',
  async up(db: Kysely<Database>): Promise<void> {
    const columns = [
      ['boms', 'created_by'],
      ['routings', 'created_by'],
      ['production_audit_entries', 'actor_id'],
      ['material_transactions', 'actor_id'],
      ['qc_records', 'inspected_by'],
      ['finished_goods_receipts', 'posted_by'],
      ['job_tickets', 'karigar_id'],
    ] as const;
    for (const [table, column] of columns) {
      await db.schema.alterTable(table)
        .alterColumn(column, (c) => c.setDataType('text'))
        .execute();
    }
  },
};
