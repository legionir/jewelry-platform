/**
 * @jip/database — سیاست خواندن عضویت‌های خود کاربر (پیش از انتخاب سازمان).
 *
 * مسیر `GET /me/memberships` باید عضویت‌های کاربر را پیش از آنکه سازمانی در
 * نشست تنظیم شود برگرداند. با RLS سازمانی و نقش غیر-superuser این خواندن صفر
 * ردیف می‌داد. این policy فقط SELECT و فقط ردیف‌هایی را مجاز می‌کند که
 * `user_id` برابر `app.current_user_id` نشست (تنظیم‌شده با set_config محلی در
 * تراکنش) باشد؛ هرگز دسترسی بین‌کاربری نمی‌دهد.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

const CURRENT_USER = sql`NULLIF(current_setting('app.current_user_id', true), '')::uuid`;

export const migration: Migration = {
  name: '043_membership_self_read',
  async up(db: Kysely<Database>): Promise<void> {
    await sql`ALTER TABLE IF EXISTS memberships ENABLE ROW LEVEL SECURITY`.execute(db);
    await sql`ALTER TABLE IF EXISTS memberships FORCE ROW LEVEL SECURITY`.execute(db);
    await sql`DROP POLICY IF EXISTS membership_self_read ON memberships`.execute(db);
    await sql`CREATE POLICY membership_self_read ON memberships FOR SELECT USING (user_id = ${CURRENT_USER})`.execute(db);
  },
};
