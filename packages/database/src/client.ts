/**
 * @jip/database — ساخت اتصال Kysely از روی DATABASE_URL با pg Pool.
 *
 * نکته امنیتی: استخر اتصال هیچ context سازمانی روی session نگه نمی‌دارد؛
 * tenant context فقط با `withTenant` و `SET LOCAL` داخل transaction اعمال
 * می‌شود تا بین requestها نشت نکند.
 */

import { Pool, type PoolConfig } from 'pg';
import { Kysely, PostgresDialect } from 'kysely';
import type { Database } from './schema.ts';

/** تنظیمات ساخت اتصال پایگاه‌داده. */
export interface CreateDbOptions {
  /** رشته اتصال PostgreSQL؛ در نبود آن از `DATABASE_URL` خوانده می‌شود. */
  databaseUrl?: string;
  /** حداکثر اتصال هم‌زمان استخر (پیش‌فرض 10). */
  max?: number;
  /** مهلت بیکاری اتصال به میلی‌ثانیه (پیش‌فرض 30_000). */
  idleTimeoutMillis?: number;
  /** مهلت گرفتن اتصال از استخر به میلی‌ثانیه (پیش‌فرض 10_000). */
  connectionTimeoutMillis?: number;
}

/** نمونه Kysely متصل به PostgreSQL با تایپ اسکیمای JIP. */
export type JipDb = Kysely<Database>;

/**
 * ساخت نمونه Kysely از روی `DATABASE_URL` یا تنظیمات صریح.
 *
 * @param options تنظیمات اتصال؛ `databaseUrl` در نبود آن از محیط خوانده می‌شود.
 * @throws وقتی هیچ رشته اتصالی در دسترس نباشد.
 */
export function createDb(options: CreateDbOptions = {}): JipDb {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error(
      'createDb: DATABASE_URL تنظیم نشده است. آن را در env یا options.databaseUrl بدهید.',
    );
  }

  const poolConfig: PoolConfig = {
    connectionString: databaseUrl,
    max: options.max ?? Number(process.env.DB_POOL_MAX ?? 10),
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30_000,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 10_000,
  };

  const pool = new Pool(poolConfig);

  // جلوگیری از کرش فرآیند روی خطای idle client؛ خطاها در سطح query مدیریت می‌شوند.
  pool.on('error', (error) => {
    // eslint-disable-next-line no-console -- نقطه ورود لاگ ساختاری در فاز 3 تکمیل می‌شود.
    console.error('[db] idle client error', error.message);
  });

  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool }),
  });
}

/** بستن تمیز استخر اتصال (برای shutdown و تست‌ها). */
export async function destroyDb(db: JipDb): Promise<void> {
  await db.destroy();
}
