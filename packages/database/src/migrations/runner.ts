/**
 * @jip/database — اجراکننده migration سبک و بدون وابستگی سنگین.
 *
 * رفتار:
 * - جدول `schema_migrations` را در صورت نبود می‌سازد.
 * - فقط migrationهای اجرانشده را به ترتیب نام اجرا می‌کند (idempotent).
 * - هر migration در یک transaction مستقل اجرا می‌شود؛ خطا کل اجرا را متوقف می‌کند.
 * - هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود؛
 *   نام migration به‌عنوان پارامتر bind می‌شود.
 */

import { sql, type Kysely, type Transaction } from 'kysely';
import type { Database } from '../schema.ts';

/** یک migration قابل اجرا. */
export interface Migration {
  /** نام یکتا و مرتب‌شونده (مثلاً `001_initial`). */
  name: string;
  /** تغییرات اسکیما؛ داخل یک transaction اجرا می‌شود. */
  up: (db: Kysely<Database>) => Promise<void>;
}

/** نتیجه اجرای migrationها. */
export interface MigrationResult {
  /** نام migrationهایی که در این اجرا اعمال شدند. */
  applied: string[];
  /** نام migrationهایی که از قبل اجرا شده بودند و رد شدند. */
  skipped: string[];
}

/**
 * اجرای migrationها روی یک اتصال موجود.
 *
 * @param db نمونه Kysely (معمولاً از `createDb()`).
 * @param migrations فهرست migrationها به ترتیب اجرا.
 */
export async function runMigrations(
  db: Kysely<Database>,
  migrations: readonly Migration[],
): Promise<MigrationResult> {
  await ensureMigrationsTable(db);

  const executed = new Set(await executedMigrationNames(db));
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of migrations) {
    if (executed.has(migration.name)) {
      skipped.push(migration.name);
      continue;
    }

    await db.transaction().execute(async (trx) => {
      await migration.up(trx);
      await recordMigration(trx, migration.name);
    });

    applied.push(migration.name);
    executed.add(migration.name);
  }

  return { applied, skipped };
}

async function ensureMigrationsTable(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('schema_migrations')
    .ifNotExists()
    .addColumn('name', 'text', (col) => col.primaryKey())
    .addColumn('executed_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function executedMigrationNames(db: Kysely<Database>): Promise<string[]> {
  const rows = await db
    .selectFrom('schema_migrations')
    .select('name')
    .orderBy('name', 'asc')
    .execute();
  return rows.map((row) => row.name);
}

async function recordMigration(
  trx: Transaction<Database>,
  name: string,
): Promise<void> {
  await trx
    .insertInto('schema_migrations')
    .values({ name })
    .onConflict((oc) => oc.column('name').doNothing())
    .execute();
}
