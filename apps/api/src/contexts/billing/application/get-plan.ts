/**
 * Billing context — use case «خواندن پلن».
 */

import { PlanNotFoundError } from '../domain/errors.js';
import type { PlanRepository } from './ports.js';

/** وابستگی‌های use case خواندن پلن. */
export interface GetPlanDeps {
  planRepository: PlanRepository;
}

/** خروجی use case. */
export type GetPlanOutput = {
  id: string;
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays: number;
  isActive: boolean;
  features: readonly string[];
  limits: {
    maxUsers?: number;
    maxLocations?: number;
    maxSkus?: number;
    maxMonthlyOrders?: number;
  };
  createdAt: Date;
  updatedAt: Date;
};

/** اجرای use case خواندن پلن با شناسه. */
export async function getPlan(
  deps: GetPlanDeps,
  id: string,
): Promise<GetPlanOutput> {
  const plan = await deps.planRepository.findById(id);
  if (plan === null) {
    throw new PlanNotFoundError(id);
  }
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    priceRial: plan.priceRial,
    billingCycle: plan.billingCycle,
    trialDays: plan.trialDays,
    isActive: plan.isActive,
    features: plan.features,
    limits: plan.limits,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}
