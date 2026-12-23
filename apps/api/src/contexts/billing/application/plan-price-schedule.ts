/**
 * Billing context — use caseهای «زمان‌بندی قیمت پلن».
 *
 * - schedulePlanPriceChange: ثبت قیمت جدید با تاریخ اعتبار آینده. قیمت فعلی تا
 *   آن لحظه دست‌نخورده می‌ماند؛ زمان‌بندی فعال قبلی جایگزین می‌شود.
 * - applyDuePlanPriceChanges: در دور تمدید صدا زده می‌شود و پلن‌هایی را که
 *   تاریخ اعتبارشان رسیده به قیمت جدید منتقل می‌کند (قیمت قفل‌شدهٔ اشتراک‌های
 *   موجود دست نمی‌خورد؛ فقط تمدیدهای بعدی مبنای جدید می‌گیرند).
 */

import { InvalidPlanConfigError, PlanNotFoundError } from '../domain/errors.js';
import type { Plan } from '../domain/plan.js';
import type { Clock, PlanRepository } from './ports.js';

export interface PlanPriceScheduleDeps {
  planRepository: PlanRepository;
}

export interface SchedulePlanPriceChangeInput {
  planId: string;
  newPriceRial: number;
  effectiveAt: Date;
}

export interface SchedulePlanPriceChangeDeps extends PlanPriceScheduleDeps {
  clock: Clock;
}

/** ثبت قیمت زمان‌بندی‌شده برای یک پلن. */
export async function schedulePlanPriceChange(
  deps: SchedulePlanPriceChangeDeps,
  input: SchedulePlanPriceChangeInput,
): Promise<Plan> {
  if (
    typeof input.newPriceRial !== 'number' ||
    !Number.isInteger(input.newPriceRial) ||
    input.newPriceRial < 0
  ) {
    throw new InvalidPlanConfigError('priceRial باید عدد صحیح غیرمنفی باشد.');
  }
  const now = deps.clock.now();
  if (Number.isNaN(input.effectiveAt.getTime())) {
    throw new InvalidPlanConfigError('effectiveAt تاریخ معتبر نیست.');
  }
  if (input.effectiveAt.getTime() <= now.getTime()) {
    throw new InvalidPlanConfigError('تاریخ اعتبار باید در آینده باشد.');
  }
  const plan = await deps.planRepository.findById(input.planId);
  if (plan === null) {
    throw new PlanNotFoundError(input.planId);
  }
  return deps.planRepository.update({
    ...plan,
    pendingPriceRial: input.newPriceRial,
    priceEffectiveAt: input.effectiveAt,
    updatedAt: now,
  });
}

export interface AppliedPriceChange {
  planId: string;
  code: string;
  previousPriceRial: number;
  newPriceRial: number;
  effectiveAt: Date;
  appliedAt: Date;
}

/** اعمال قیمت‌های زمان‌بندی‌شده‌ای که تاریخ اعتبارشان رسیده است. */
export async function applyDuePlanPriceChanges(
  deps: PlanPriceScheduleDeps,
  now: Date,
): Promise<AppliedPriceChange[]> {
  const due = await deps.planRepository.listWithDuePriceChange(now);
  const applied: AppliedPriceChange[] = [];
  for (const plan of due) {
    if (plan.pendingPriceRial === null || plan.pendingPriceRial === undefined) continue;
    if (plan.priceEffectiveAt === null || plan.priceEffectiveAt === undefined) continue;
    const previousPriceRial = plan.priceRial;
    const newPriceRial = plan.pendingPriceRial;
    await deps.planRepository.update({
      ...plan,
      priceRial: newPriceRial,
      pendingPriceRial: null,
      priceEffectiveAt: null,
      updatedAt: now,
    });
    applied.push({
      planId: plan.id,
      code: plan.code,
      previousPriceRial,
      newPriceRial,
      effectiveAt: plan.priceEffectiveAt,
      appliedAt: now,
    });
  }
  return applied;
}
