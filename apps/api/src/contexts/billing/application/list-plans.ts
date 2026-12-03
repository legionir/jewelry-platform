/**
 * Billing context — use case «فهرست پلن‌ها».
 */

import type { PlanRepository } from './ports.js';

/** خروجی use case. */
export type ListPlansOutput = {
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
}[];

/** وابستگی‌های use case فهرست پلن‌ها. */
export interface ListPlansDeps {
  planRepository: PlanRepository;
}

/** اجرای use case فهرست پلن‌ها. */
export async function listPlans(
  deps: ListPlansDeps,
): Promise<ListPlansOutput> {
  const plans = await deps.planRepository.list();
  return plans.map((plan) => ({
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
  }));
}
