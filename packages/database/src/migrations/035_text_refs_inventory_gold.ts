/**
 * @jip/database — هم‌راستایی نوع ستون‌های مرجع/کاربر با قرارداد API.
 *
 * قرارداد API برای `referenceId` و `postedBy` رشتهٔ آزاد (حداکثر ۲۵۵ نویسه)
 * است (مثلاً `manual` یا `system`)؛ ستون‌های uuid در PostgreSQL این مقادیر را
 * رد می‌کردند. به text تغییر می‌کنند تا مسیرهای واقعی با Kysely کار کنند.
 * `lots.source_id` هم شناسهٔ منبع (skuId آزاد یا شناسهٔ حساب فلز) را نگه می‌دارد.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '035_text_refs_inventory_gold',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.alterTable('metal_movements')
      .alterColumn('reference_id', (c) => c.setDataType('text'))
      .alterColumn('posted_by', (c) => c.setDataType('text'))
      .execute();
    await db.schema.alterTable('stock_movements')
      .alterColumn('posted_by', (c) => c.setDataType('text'))
      .execute();
    await db.schema.alterTable('lots')
      .alterColumn('source_id', (c) => c.setDataType('text'))
      .execute();
  },
};
