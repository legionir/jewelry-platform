/**
 * بررسی مسیر ارتقای migration‌ها (1.1): شبیه‌سازی دیتابیس نصب‌شدهٔ قدیمی،
 * سپس ارتقا به آخرین نسخه و اجرای دوباره برای idempotency.
 *
 *   DATABASE_URL=postgres://... tsx src/scripts/migrate-upgrade-check.ts
 *   UPGRADE_FROM_COUNT=12 (پیش‌فرض) تعداد migrationهای نسخهٔ قدیمی
 */
import { createDb, destroyDb, migrations, runMigrations } from '@jip/database';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL تنظیم نشده است.');
  }
  const cut = Number(process.env.UPGRADE_FROM_COUNT ?? '12');
  if (!Number.isInteger(cut) || cut < 1 || cut >= migrations.length) {
    throw new Error(`UPGRADE_FROM_COUNT نامعتبر: ${cut}`);
  }

  const db = createDb({ databaseUrl });
  try {
    // ۱) نسخهٔ قدیمی: فقط migrationهای ابتدایی اعمال می‌شوند.
    const prefix = migrations.slice(0, cut);
    const old = await runMigrations(db, prefix);
    if (old.applied.length !== prefix.length || old.skipped.length !== 0) {
      throw new Error('اعمال نسخهٔ قدیمی با انتظار برابر نبود.');
    }

    // ۲) ارتقا: فقط migrationهای جدید باید اعمال و بقیه skip شوند.
    const upgrade = await runMigrations(db, migrations);
    if (upgrade.applied.length !== migrations.length - cut) {
      throw new Error(`تعداد applied ارتقا ${upgrade.applied.length} برابر ${migrations.length - cut} نبود.`);
    }
    if (upgrade.skipped.length !== cut) {
      throw new Error(`تعداد skipped ارتقا ${upgrade.skipped.length} برابر ${cut} نبود.`);
    }

    // ۳) اجرای دوباره: هیچ چیزی نباید اعمال شود (idempotent).
    const again = await runMigrations(db, migrations);
    if (again.applied.length !== 0 || again.skipped.length !== migrations.length) {
      throw new Error('اجرای دوبارهٔ migrationها idempotent نبود.');
    }

    console.log(
      JSON.stringify({
        oldVersionApplied: old.applied.length,
        appliedOnUpgrade: upgrade.applied.length,
        skippedOnUpgrade: upgrade.skipped.length,
        appliedOnRerun: again.applied.length,
        totalMigrations: migrations.length,
      }),
    );
  } finally {
    await destroyDb(db);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
