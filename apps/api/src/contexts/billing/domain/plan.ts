/**
 * Billing context — entity پلن و حق دسترسی (entitlement).
 *
 * مبلغ فقط integer ریال (BIGINT) است؛ هرگز float.
 */

import { InvalidPlanConfigError } from './errors.js';

/** دوره صورتحساب. */
export type BillingCycle = 'monthly' | 'yearly';

/** محدودیت‌های پلن. */
export interface PlanLimits {
  maxUsers?: number;
  maxLocations?: number;
  maxSkus?: number;
  maxMonthlyOrders?: number;
}

/** entity پلن. */
export interface Plan {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly priceRial: number; // integer BIGINT, never float
  readonly billingCycle: BillingCycle;
  readonly trialDays: number;
  readonly isActive: boolean;
  readonly features: readonly string[];
  readonly limits: PlanLimits;
  /** قیمت زمان‌بندی‌شده (در انتظار اعتبار در priceEffectiveAt). */
  readonly pendingPriceRial?: number | null;
  /** لحظهٔ اعتبار قیمت زمان‌بندی‌شده؛ null یعنی زمان‌بندی فعالی نیست. */
  readonly priceEffectiveAt?: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** نقشه feature key → مجاز/غیرمجاز و limit → مقدار عددی. */
export interface Entitlement {
  readonly feature: string;
  readonly allowed: boolean;
  readonly limitValue?: number | undefined;
}

/** ورودی ساخت پلن. */
export interface CreatePlanInput {
  id: string;
  code: string;
  name: string;
  priceRial: number;
  billingCycle: BillingCycle;
  trialDays?: number | undefined;
  features?: string[] | undefined;
  limits?: PlanLimits | undefined;
  createdAt?: Date | undefined;
}

/** فهرست مقادیر مجاز billingCycle. */
export const BILLING_CYCLES: readonly BillingCycle[] = ['monthly', 'yearly'];

/** آیا billingCycle معتبر است؟ */
export function isValidBillingCycle(value: string): value is BillingCycle {
  return value === 'monthly' || value === 'yearly';
}

/**
 * ساخت نمونه پلن با اعتبارسنجی:
 * - priceRial >= 0 و عدد صحیح
 * - billingCycle معتبر
 * - limits غیرمنفی و عدد صحیح
 */
export function createPlan(input: CreatePlanInput): Plan {
  if (
    typeof input.priceRial !== 'number' ||
    !Number.isInteger(input.priceRial) ||
    input.priceRial < 0
  ) {
    throw new InvalidPlanConfigError('priceRial باید عدد صحیح غیرمنفی باشد.');
  }
  if (!isValidBillingCycle(input.billingCycle)) {
    throw new InvalidPlanConfigError(`billingCycle نامعتبر است: ${input.billingCycle}`);
  }
  if (
    input.trialDays !== undefined &&
    (typeof input.trialDays !== 'number' || !Number.isInteger(input.trialDays) || input.trialDays < 0)
  ) {
    throw new InvalidPlanConfigError('trialDays باید عدد صحیح غیرمنفی باشد.');
  }
  const limits = input.limits ?? {};
  for (const [key, value] of Object.entries(limits)) {
    if (value !== undefined && (typeof value !== 'number' || !Number.isInteger(value) || value < 0)) {
      throw new InvalidPlanConfigError(`حد ${key} باید عدد صحیح غیرمنفی باشد.`);
    }
  }

  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    code: input.code,
    name: input.name,
    priceRial: input.priceRial,
    billingCycle: input.billingCycle,
    trialDays: input.trialDays ?? 0,
    isActive: true,
    features: input.features ?? [],
    limits,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * نقشه حق دسترسی: feature key → مجاز/غیرمجاز و limit → مقدار عددی.
 * اگر feature در لیست ویژگی‌های پلن نباشد، allowed=false و limitValue نامشخص.
 */
export function entitlementFor(feature: string, plan: Plan): Entitlement {
  const allowed = plan.features.includes(feature);
  let limitValue: number | undefined;
  if (allowed) {
    switch (feature) {
      case 'maxUsers':
        limitValue = plan.limits.maxUsers;
        break;
      case 'maxLocations':
        limitValue = plan.limits.maxLocations;
        break;
      case 'maxSkus':
        limitValue = plan.limits.maxSkus;
        break;
      case 'maxMonthlyOrders':
        limitValue = plan.limits.maxMonthlyOrders;
        break;
    }
  }
  return { feature, allowed, limitValue };
}
