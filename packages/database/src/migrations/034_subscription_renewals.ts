/**
 * @jip/database — ستون‌های تمدید و قیمت قفل‌شده اشتراک.
 *
 * - cancel_at_period_end: لغو در پایان دوره جاری (بدون قطع دسترسی فوری).
 * - price_rial: قیمت قفل‌شدهٔ پلن در لحظه شروع دوره؛ تغییر بعدی قیمت پلن روی
 *   اشتراک‌های موجود اثر ندارد. ردیف‌های موجود با قیمت فعلی پلن پر می‌شوند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '034_subscription_renewals',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema
      .alterTable('subscriptions')
      .addColumn('cancel_at_period_end', 'boolean', (c) => c.notNull().defaultTo(false))
      .addColumn('price_rial', 'bigint')
      .execute();

    await sql`
      UPDATE subscriptions s
      SET price_rial = p.price_rial
      FROM plans p
      WHERE p.id = s.plan_id AND s.price_rial IS NULL
    `.execute(db);
  },
};
