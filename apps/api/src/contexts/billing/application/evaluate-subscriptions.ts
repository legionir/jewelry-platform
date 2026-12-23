/**
 * Billing context — use case «ارزیابی چرخه حیات اشتراک‌ها».
 *
 * در هر اجرا اشتراک‌های سررسیدشده را می‌یابد و وضعیت آن‌ها را جلو می‌برد:
 * trial منقضی → expired؛ پایان دوره active → past_due با مهلت grace؛
 * پایان مهلت → suspended. idempotent است؛ اجرای دوباره تغییری ایجاد نمی‌کند.
 */

import { DEFAULT_GRACE_DAYS, evaluateLifecycle } from '../domain/lifecycle.js';
import { SubscriptionNotFoundError } from '../domain/errors.js';
import type { Subscription } from '../domain/subscription.js';
import type { Clock, SubscriptionRepository } from './ports.js';

/** وابستگی‌های use case ارزیابی. */
export interface EvaluateSubscriptionsDeps {
  subscriptionRepository: SubscriptionRepository;
  clock: Clock;
  /** تعداد روز مهلت پس از پایان دوره پرداختی (پیش‌فرض ۷). */
  graceDays?: number;
}

/** ورودی use case. */
export interface EvaluateSubscriptionsInput {
  limit?: number;
}

/** خروجی use case. */
export interface EvaluateSubscriptionsOutput {
  evaluated: number;
  updated: number;
  suspended: number;
  expired: number;
  items: Array<{
    id: string;
    organizationId: string;
    from: string;
    to: string;
    events: string[];
  }>;
}

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;

/** ارزیابی تمام اشتراک‌های سررسیدشده. */
export async function evaluateDueSubscriptions(
  deps: EvaluateSubscriptionsDeps,
  input: EvaluateSubscriptionsInput = {},
): Promise<EvaluateSubscriptionsOutput> {
  const now = deps.clock.now();
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const due = await deps.subscriptionRepository.listDueForLifecycle(now, limit);

  const output: EvaluateSubscriptionsOutput = {
    evaluated: due.length,
    updated: 0,
    suspended: 0,
    expired: 0,
    items: [],
  };

  for (const subscription of due) {
    const result = evaluateLifecycle(subscription, now, {
      graceDays: deps.graceDays ?? DEFAULT_GRACE_DAYS,
    });
    if (!result.changed) continue;
    const saved = await deps.subscriptionRepository.update(result.subscription);
    output.updated += 1;
    if (saved.status === 'suspended') output.suspended += 1;
    if (saved.status === 'expired') output.expired += 1;
    output.items.push({
      id: saved.id,
      organizationId: saved.organizationId,
      from: subscription.status,
      to: saved.status,
      events: result.events,
    });
  }

  return output;
}

/** ارزیابی یک اشتراک مشخص (مثلاً هنگام خواندن اشتراک یا enforce حق دسترسی). */
export async function evaluateSubscriptionById(
  deps: EvaluateSubscriptionsDeps,
  subscriptionId: string,
): Promise<{ subscription: Subscription; changed: boolean; events: string[] }> {
  const existing = await deps.subscriptionRepository.findById(subscriptionId);
  if (existing === null) {
    throw new SubscriptionNotFoundError(subscriptionId);
  }
  return evaluateAndPersist(deps, existing);
}

/** ارزیابی اشتراک فعلی سازمان. */
export async function evaluateSubscriptionForOrganization(
  deps: EvaluateSubscriptionsDeps,
  organizationId: string,
): Promise<{ subscription: Subscription | null; changed: boolean; events: string[] }> {
  const existing = await deps.subscriptionRepository.findByOrganization(organizationId);
  if (existing === null) return { subscription: null, changed: false, events: [] };
  return evaluateAndPersist(deps, existing);
}

async function evaluateAndPersist(
  deps: EvaluateSubscriptionsDeps,
  existing: Subscription,
): Promise<{ subscription: Subscription; changed: boolean; events: string[] }> {
  const result = evaluateLifecycle(existing, deps.clock.now(), {
    graceDays: deps.graceDays ?? DEFAULT_GRACE_DAYS,
  });
  if (!result.changed) {
    return { subscription: existing, changed: false, events: [] };
  }
  const saved = await deps.subscriptionRepository.update(result.subscription);
  return { subscription: saved, changed: true, events: result.events };
}
