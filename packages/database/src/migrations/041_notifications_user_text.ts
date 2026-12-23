/**
 * @jip/database — notifications: ستون user_id از uuid به text.
 *
 * مسیرهای اعلان شناسهٔ گیرنده را رشتهٔ آزاد (کوئری/بدنه) می‌پذیرند؛ ستون uuid
 * این مقادیر را در Postgres رد می‌کرد.
 */

import type { Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '041_notifications_user_text',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.alterTable('notifications')
      .alterColumn('user_id', (c) => c.setDataType('text'))
      .execute();
  },
};
