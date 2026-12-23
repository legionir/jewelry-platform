/**
 * @jip/database — دامنهٔ پلتفرم (platform scope) برای RLS.
 *
 * برخی عملیات عمداً بین‌سازمانی‌اند: worker جعبهٔ خروجی (listPending)، گزارش
 * درآمد پلتفرم، تلاش مجدد پرداخت‌های ناموفق و گزارش‌های مدیریتی. پیش از این
 * این کوئری‌ها فقط چون کاربر اتصال superuser بود کار می‌کردند و با نقش عادی
 * صفر ردیف می‌دادند. این migration برای هر جدول دارای RLS یک policy مجاز
 * از نوع FOR ALL اضافه می‌کند که فقط وقتی برقرار است که برنامه به‌صراحت
 * `set_config('app.platform_scope', 'on', true)` را در همان تراکنش کوتاه
 * تنظیم کرده باشد (باگ‌فیکس‌نشده: پیش‌فرض همچنان fail-closed است).
 *
 * محدودیت امنیتی: این تنظیم یک GUC سطح session/transaction است؛ مانند
 * app.current_organization_id مرز آن «کد برنامه» است نه مجوز دیتابیس. هر
 * مسیر کاربری که آن را تنظیم نکند (تمام routeهای عادی) هیچ تغییری نمی‌بیند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '044_platform_scope',
  async up(db: Kysely<Database>): Promise<void> {
    await sql`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN
          SELECT c.relname AS tablename
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = true
        LOOP
          EXECUTE format('DROP POLICY IF EXISTS platform_scope ON %I', r.tablename);
          EXECUTE format(
            'CREATE POLICY platform_scope ON %I FOR ALL ' ||
            'USING (current_setting(''app.platform_scope'', true) = ''on'') ' ||
            'WITH CHECK (current_setting(''app.platform_scope'', true) = ''on'')',
            r.tablename
          );
        END LOOP;
      END $$;
    `.execute(db);
  },
};
