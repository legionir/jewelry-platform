/**
 * Billing context — enforce حق دسترسی (entitlement) روی یک پلن.
 *
 * توابع ساده‌ای برای بررسی حق دسترسی فراهم می‌کند:
 * hasFeature، getLimit، assertFeature و assertWithinLimit.
 *
 * مبلغ فقط integer ریال است؛ این ماژول side-effect ندارد.
 */

import type { Plan } from './plan.js';
import { entitlementFor } from './plan.js';
import { FeatureNotEntitledError, LimitExceededError } from './errors.js';

/** آیا پلن این feature را دارد؟ */
export function hasFeature(plan: Plan, featureKey: string): boolean {
  return entitlementFor(featureKey, plan).allowed;
}

/** مقدار limit پلن برای limitKey (null یعنی نامحدود). */
export function getLimit(plan: Plan, limitKey: string): number | null {
  const ent = entitlementFor(limitKey, plan);
  if (!ent.allowed) return null;
  return ent.limitValue ?? null;
}

/** اگر پلن feature را ندارد، FeatureNotEntitledError (403) می‌پرتابد. */
export function assertFeature(plan: Plan, featureKey: string): void {
  if (!hasFeature(plan, featureKey)) {
    throw new FeatureNotEntitledError(featureKey);
  }
}

/**
 * اگر usage >= limit بود LimitExceededError (403) می‌پرتابد.
 * limit نامحدود (null) همیشه pass می‌کند.
 */
export function assertWithinLimit(
  plan: Plan,
  limitKey: string,
  currentUsage: number,
): void {
  const limit = getLimit(plan, limitKey);
  if (limit === null) return;
  if (currentUsage >= limit) {
    throw new LimitExceededError(limitKey, currentUsage, limit);
  }
}
