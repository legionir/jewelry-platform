/**
 * Billing context — use case «ایجاد پلن».
 */

import { createPlan } from '../domain/plan.js';
import type { PlanRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case ایجاد پلن. */
export interface CreatePlanDeps {
  planRepository: PlanRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreatePlanInput {
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays?: number;
  features?: string[];
  limits?: {
    maxUsers?: number;
    maxLocations?: number;
    maxSkus?: number;
    maxMonthlyOrders?: number;
  };
}

/** خروجی use case. */
export interface CreatePlanOutput {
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
}

/** اجرای use case ایجاد پلن. */
export async function createPlanUseCase(
  deps: CreatePlanDeps,
  input: CreatePlanInput,
): Promise<CreatePlanOutput> {
  const plan = createPlan({
    id: deps.idGenerator.generate(),
    code: input.code,
    name: input.name,
    priceRial: input.priceRial,
    billingCycle: input.billingCycle,
    trialDays: input.trialDays ?? 0,
    features: input.features ?? [],
    limits: input.limits ?? {},
    createdAt: deps.clock.now(),
  });

  const saved = await deps.planRepository.create(plan);
  return {
    id: saved.id,
    code: saved.code,
    name: saved.name,
    priceRial: saved.priceRial,
    billingCycle: saved.billingCycle,
    trialDays: saved.trialDays,
    isActive: saved.isActive,
    features: saved.features,
    limits: saved.limits,
    createdAt: saved.createdAt,
    updatedAt: saved.updatedAt,
  };
}
