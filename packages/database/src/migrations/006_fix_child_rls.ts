/**
 * @jip/database — اصلاح RLS جدول‌های فرزند (contacts/variants).
 *
 * مشکل: 003 روی contacts هیچ policy نگذاشت (نشت مستأجر) و 004 روی variants
 * policy گذاشت که به ستون ناموجود organization_id ارجاع می‌دهد (روی PG واقعی
 * خطا می‌دهد). هر دو به policy مبتنی بر EXISTS روی جدول والد تغییر می‌کنند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '006_fix_child_rls',
  async up(db: Kysely<Database>): Promise<void> {
    await enableChildRls(db, 'contacts', 'parties', 'id', 'party_id');
    await enableChildRls(db, 'variants', 'skus', 'id', 'sku_id');
  },
};
