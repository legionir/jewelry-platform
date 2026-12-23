/**
 * Billing context — سرویس enforce حق دسترسی بر اساس اشتراک فعال سازمان.
 *
 * با توجه به اشتراک فعال سازمان، plan آن را می‌خواند و assertFeature /
 * assertWithinLimit را اجرا می‌کند. اگر اشتراک فعال نباشد
 * (suspended/canceled/expired و ...) SubscriptionInactiveError (403) می‌دهد.
 */

import { SubscriptionInactiveError } from '../domain/errors.js';
import { assertFeature, assertWithinLimit } from '../domain/entitlement.js';
import { hasPaidAccess } from '../domain/lifecycle.js';
import type { Plan } from '../domain/plan.js';
import type { Subscription } from '../domain/subscription.js';
import { systemClock, type Clock, type PlanRepository, type SubscriptionRepository } from './ports.js';

/** وابستگی‌های سرویس enforce. */
export interface EntitlementEnforcementDeps {
  planRepository: PlanRepository;
  subscriptionRepository: SubscriptionRepository;
  /** ساعت ارزیابی (پیش‌فرض: ساعت سیستم) تا انقضای trial/دوره بدون job هم اعمال شود. */
  clock?: Clock;
}

/** نتیجه یافتن اشتراک فعال و پلن آن. */
interface ActivePlan {
  subscription: Subscription;
  plan: Plan;
}

/**
 * اشتراک فعال سازمان را می‌یابد و پلن مربوطه را برمی‌گرداند.
 * وضعیت‌های active و trial به‌عنوان فعال محسوب می‌شوند؛ بقیه
 * (suspended/canceled/expired/past_due/grace) باعث پرتاب
 * SubscriptionInactiveError می‌شوند.
 */
async function findActivePlan(
  deps: EntitlementEnforcementDeps,
  organizationId: string,
): Promise<ActivePlan> {
  const subscription = await deps.subscriptionRepository.findByOrganization(
    organizationId,
  );
  if (subscription === null) {
    throw new SubscriptionInactiveError(organizationId, 'none');
  }
  if (subscription.status !== 'active' && subscription.status !== 'trial' && subscription.status !== 'grace') {
    throw new SubscriptionInactiveError(organizationId, subscription.status);
  }
  // حتی با status فعال، پایان trial/دوره/مهلت باعث قطع دسترسی می‌شود.
  const now = (deps.clock ?? systemClock).now();
  if (!hasPaidAccess(subscription, now)) {
    throw new SubscriptionInactiveError(organizationId, subscription.status);
  }

  const plan = await deps.planRepository.findById(subscription.planId);
  if (plan === null) {
    throw new SubscriptionInactiveError(organizationId, 'plan-not-found');
  }
  if (!plan.isActive) {
    throw new SubscriptionInactiveError(organizationId, 'plan-inactive');
  }

  return { subscription, plan };
}

/**
 * feature را برای سازمان اجرا می‌کند. اگر سازمان اشتراک فعال نداشته باشد یا
 * پلن این feature را نداشته باشد، خطای 403 (FeatureNotEntitledError) می‌پرتابد.
 */
export async function enforceFeature(
  deps: EntitlementEnforcementDeps,
  organizationId: string,
  featureKey: string,
): Promise<void> {
  const { plan } = await findActivePlan(deps, organizationId);
  assertFeature(plan, featureKey);
}

/**
 * limit را برای سازمان اجرا می‌کند. اگر سازمان اشتراک فعال نداشته باشد یا
 * استفاده از حد مجاز بیشتر باشد، خطای 403 (LimitExceededError) می‌پرتابد.
 * limit نامحدود (null) همیشه pass می‌کند.
 */
export async function enforceLimit(
  deps: EntitlementEnforcementDeps,
  organizationId: string,
  limitKey: string,
  currentUsage: number,
): Promise<void> {
  const { plan } = await findActivePlan(deps, organizationId);
  assertWithinLimit(plan, limitKey, currentUsage);
}
