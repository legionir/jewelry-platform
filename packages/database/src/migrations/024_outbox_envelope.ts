/**
 * @jip/database — افزودن envelope استاندارد به outbox_messages.
 *
 * ستون‌های تازه (nullable در ابتدا برای سازگاری با رکوردهای موجود):
 * - event_type: نوع رویداد (برای رکوردهای قدیمی از topic پر می‌شود)
 * - schema_version: نسخه اسکیمای رویداد (پیش‌فرض ۱)
 * - occurred_at: زمان رخداد دامنه (برای رکوردهای قدیمی همان created_at)
 * - actor_id: کاربر/سرویسی که رویداد را رقم زد (nullable)
 * - correlation_id / causation_id: زنجیره علی رویدادها (nullable)
 * - aggregate_version: نسخه aggregate مبدأ (nullable)
 *
 * backfill داخل همین migration انجام می‌شود تا GAP گزارش‌شده (correlationId
 * صفر) بسته شود؛ رکوردهای تازه از این پس envelope کامل دارند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '024_outbox_envelope',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.alterTable('outbox_messages').addColumn('event_type', 'text').execute();
    await db.schema
      .alterTable('outbox_messages')
      .addColumn('schema_version', 'integer', (col) => col.notNull().defaultTo(1))
      .execute();
    await db.schema.alterTable('outbox_messages').addColumn('occurred_at', 'timestamptz').execute();
    await db.schema.alterTable('outbox_messages').addColumn('actor_id', 'uuid').execute();
    await db.schema.alterTable('outbox_messages').addColumn('correlation_id', 'text').execute();
    await db.schema.alterTable('outbox_messages').addColumn('causation_id', 'text').execute();
    await db.schema.alterTable('outbox_messages').addColumn('aggregate_version', 'integer').execute();

    await sql
      .raw(
        'UPDATE outbox_messages SET event_type = topic WHERE event_type IS NULL',
      )
      .execute(db);
    await sql
      .raw('UPDATE outbox_messages SET occurred_at = created_at WHERE occurred_at IS NULL')
      .execute(db);

    await db.schema.createIndex('outbox_messages_event_type_idx').ifNotExists().on('outbox_messages').column('event_type').execute();
    await db.schema.createIndex('outbox_messages_correlation_idx').ifNotExists().on('outbox_messages').column('correlation_id').execute();
  },
};
