/**
 * @jip/database — زمان‌بندی تغییر قیمت پلن.
 *
 * ادمین پلتفرم می‌تواند قیمت جدید را با تاریخ اعتبار آینده ثبت کند:
 * - pending_price_rial: قیمت جدید در انتظار اعمال (NULL یعنی زمان‌بندی فعالی نیست).
 * - price_effective_at: لحظه‌ای که قیمت جدید جایگزین price_rial می‌شود.
 *
 * تغییر قیمت روی اشتراک‌های موجود اثر فوری ندارد (قیمت در subscriptions.price_rial
 * قفل است) و فقط از تمدید بعدی پس از اعمال، مبنای فاکتور قرار می‌گیرد.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '045_plan_price_schedule',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema
      .alterTable('plans')
      .addColumn('pending_price_rial', 'bigint')
      .addColumn('price_effective_at', 'timestamptz')
      .execute();
  },
};
