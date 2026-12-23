/**
 * اجراکننده migrationهای @jip/database روی DATABASE_URL.
 *
 * استفاده:
 *   pnpm --filter @jip/api migrate
 *   tsx src/scripts/migrate.ts
 *
 * رفتار: فقط migrationهای اجرانشده اعمال می‌شوند (idempotent). در پایان
 * اتصال بسته می‌شود. در صورت خطا با کد غیرصفر خارج می‌شود.
 */
import { createDb, destroyDb, migrations, runMigrations } from '@jip/database';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL تنظیم نشده است.');
  }

  const db = createDb({ databaseUrl });
  try {
    const result = await runMigrations(db, migrations);
    console.log(`migrations applied: ${result.applied.length}`);
    for (const name of result.applied) {
      console.log('  + ' + name);
    }
    console.log(`migrations skipped: ${result.skipped.length}`);
  } finally {
    await destroyDb(db);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
