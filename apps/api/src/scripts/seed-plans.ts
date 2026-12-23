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
import { createPlanUseCase } from '../contexts/billing/application/create-plan.js';
import { systemClock, uuidGenerator } from '../contexts/billing/application/ports.js';

interface SeedPlan {
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays: number;
  features: string[];
  limits: { maxUsers: number; maxLocations: number; maxSkus: number; maxMonthlyOrders: number };
}

export const DEFAULT_PLANS: readonly SeedPlan[] = [
  {
    code: 'starter',
    name: 'پایه صنف',
    priceRial: 2_900_000,
    billingCycle: 'monthly',
    trialDays: 14,
    features: ['core', 'inventory', 'pos'],
    limits: { maxUsers: 5, maxLocations: 1, maxSkus: 500, maxMonthlyOrders: 200 },
  },
  {
    code: 'pro',
    name: 'حرفه‌ای',
    priceRial: 7_900_000,
    billingCycle: 'monthly',
    trialDays: 14,
    features: ['core', 'inventory', 'pos', 'accounting', 'network', 'reports'],
    limits: { maxUsers: 25, maxLocations: 3, maxSkus: 5000, maxMonthlyOrders: 2000 },
  },
  {
    code: 'enterprise',
    name: 'سازمانی سالانه',
    priceRial: 79_000_000,
    billingCycle: 'yearly',
    trialDays: 14,
    features: ['core', 'inventory', 'pos', 'accounting', 'network', 'reports', 'api'],
    limits: { maxUsers: 200, maxLocations: 50, maxSkus: 100000, maxMonthlyOrders: 100000 },
  },
];

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL تنظیم نشده است.');
  }
  const db = createDb({ databaseUrl });
  try {
    const planRepository = new KyselyPlanRepository(db);
    for (const plan of DEFAULT_PLANS) {
      const existing = await planRepository.findByCode(plan.code);
      if (existing !== null) {
        console.log(`skip (exists): ${plan.code}`);
        continue;
      }
      await createPlanUseCase(
        { planRepository, idGenerator: uuidGenerator, clock: systemClock },
        plan,
      );
      console.log(`created: ${plan.code}`);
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
