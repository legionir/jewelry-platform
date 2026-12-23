/**
 * @jip/database — keifi و authorization: ستون‌های بازیگر/کاربر آزاد به text.
 *
 * مسیرهای keifi شناسه کاربر را از توکن/هدر `x-user-id` (رشتهٔ آزاد) و
 * مسیرهای تاییدیه/نقش‌ها شناسه درخواست‌کننده و تصمیم‌گیرنده را رشتهٔ آزاد
 * می‌گیرند. ستون‌های uuid این مقادیر را در Postgres رد می‌کردند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '040_keifi_auth_actor_text',
  async up(db: Kysely<Database>): Promise<void> {
    const columns = [
      ['trades', 'created_by_user_id'],
      ['trades', 'counterparty_user_id'],
      ['deliveries', 'delivered_by_user_id'],
      ['deliveries', 'confirmed_by_user_id'],
      ['pos_transactions', 'created_by_user_id'],
      ['pos_transactions', 'reference_document_id'],
      ['repair_orders', 'customer_id'],
      ['sensitive_approvals', 'requested_by'],
      ['sensitive_approvals', 'decided_by'],
      ['role_permissions', 'updated_by'],
    ] as const;
    for (const [table, column] of columns) {
      await db.schema.alterTable(table)
        .alterColumn(column, (c) => c.setDataType('text'))
        .execute();
    }
  },
};
