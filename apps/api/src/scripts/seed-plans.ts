/**
 * Seed پلن‌های پیش‌فرض پلتفرم (idempotent بر اساس code).
 *
 * استفاده:
 *   DATABASE_URL=... pnpm --filter @jip/api seed:plans
 *
 * اگر پلنی با همان code وجود داشته باشد دست نمی‌خورد (تغییر قیمت/محدودیت‌ها
 * از پنل ادمین انجام می‌شود و روی اشتراک‌های موجود اثر ندارد تا دورهٔ بعد).
 */
import { createDb, destroyDb } from '@jip/database';
import { KyselyPlanRepository } from '../contexts/billing/infrastructure/kysely.repositories.js';
import { DEFAULT_PLANS, seedDefaultPlans } from '../contexts/billing/application/seed-default-plans.js';

export { DEFAULT_PLANS };

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL تنظیم نشده است.');
  }
  const db = createDb({ databaseUrl });
  try {
    const result = await seedDefaultPlans(new KyselyPlanRepository(db));
    for (const code of result.created) {
      console.log(`created: ${code}`);
    }
    for (const code of result.skipped) {
      console.log(`skip (exists): ${code}`);
    }
  } finally {
    await destroyDb(db);
  }
}

const isDirectRun = process.argv[1]?.endsWith('seed-plans.ts') === true;
if (isDirectRun) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
