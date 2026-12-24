/**
 * Seed پلن‌های پیش‌فرض پلتفرم (idempotent بر اساس code).
 *
 * منطق از اسکریپت جدا شده تا هم اسکریپت CLI و هم تست واحد/CI بتوانند آن را
 * اجرا و idempotency را assert کنند (7.9).
 */
import type { PlanRepository } from './ports.js';
import { createPlanUseCase } from './create-plan.js';
import { systemClock, uuidGenerator } from './ports.js';

export interface SeedPlan {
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

export interface SeedResult {
  created: string[];
  skipped: string[];
}

/** پلن‌های غایب را می‌سازد و پلن‌های موجود را دست نمی‌زند (اجرای دوباره تغییر نمی‌دهد). */
export async function seedDefaultPlans(planRepository: PlanRepository): Promise<SeedResult> {
  const result: SeedResult = { created: [], skipped: [] };
  for (const plan of DEFAULT_PLANS) {
    const existing = await planRepository.findByCode(plan.code);
    if (existing !== null) {
      result.skipped.push(plan.code);
      continue;
    }
    await createPlanUseCase({ planRepository, idGenerator: uuidGenerator, clock: systemClock }, plan);
    result.created.push(plan.code);
  }
  return result;
}
