/**
 * @jip/database — جدول credentials هویتی (اعتبارهای generic).
 *
 * DATA_MODEL §2: identity.credentials — type/secret_hash/rotated/revoked.
 * OTP خام یا password خام هرگز ذخیره نمی‌شود؛ فقط hash. جدول global است
 * (مثل sessions) و RLS سازمانی ندارد؛ دسترسی از application layer کنترل می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '025_identity_credentials',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('credentials').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('user_id', 'uuid', (c) => c.notNull().references('users.id').onDelete('cascade'))
      .addColumn('type', 'text', (c) => c.notNull())
      .addColumn('secret_hash', 'text', (c) => c.notNull())
      .addColumn('label', 'text')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('rotated_at', 'timestamptz')
      .addColumn('revoked_at', 'timestamptz')
      .addColumn('revoked_reason', 'text')
      .addCheckConstraint('credentials_type_check', sql.raw("type IN ('api_key', 'device', 'service')"))
      .execute();
    await db.schema.createIndex('credentials_user_idx').ifNotExists().on('credentials').column('user_id').execute();
  },
};
