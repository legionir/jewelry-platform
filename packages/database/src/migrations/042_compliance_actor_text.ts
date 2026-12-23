/**
 * @jip/database — compliance: ستون‌های created_by_user_id از uuid به text.
 *
 * مسیرهای compliance سازندهٔ سند را از توکن/هدر کاربر می‌گیرند و در تست‌ها
 * شناسهٔ رشته‌ای آزاد است؛ ستون uuid این مقادیر را رد می‌کرد.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '042_compliance_actor_text',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.alterTable('rulebook_versions')
      .alterColumn('created_by_user_id', (c) => c.setDataType('text')).execute();
    await db.schema.alterTable('compliance_invoices')
      .alterColumn('created_by_user_id', (c) => c.setDataType('text')).execute();
  },
};
