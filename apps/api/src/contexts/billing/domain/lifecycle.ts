/**
 * Billing context — ارزیابی چرخه حیات اشتراک بر اساس زمان.
 *
 * ماشین حالت (subscription.ts) فقط با رویدادها کار می‌کند؛ این ماژول رویدادهای
 * زمانی را استخراج می‌کند تا هیچ اشتراکی پس از پایان trial یا دوره پرداختی
 * «برای همیشه فعال» نماند:
 *
 * - trial با trialEndsAt <= now → TRIAL_ENDED (expired)
 * - active با cancelAtPeriodEnd و currentPeriodEnd <= now → CANCEL_REQUESTED (canceled)
 * - active با currentPeriodEnd <= now → PAYMENT_FAILED (past_due) + graceEndsAt = now + graceDays
 * - past_due/grace با graceEndsAt <= now → GRACE_ENDED (suspended)
 *
 * توابع pure هستند؛ هیچ side-effect ندارند.
 */

import { transition, type Subscription, type SubscriptionEvent } from './subscription.js';

/** تعداد روز پیش‌فرض مهلت (grace) پس از پایان دوره پرداختی. */
export const DEFAULT_GRACE_DAYS = 7;

/** سیاست ارزیابی چرخه حیات. */
export interface LifecyclePolicy {
  graceDays?: number;
}

/** خروجی ارزیابی یک اشتراک. */
export interface LifecycleEvaluation {
  subscription: Subscription;
  changed: boolean;
  events: SubscriptionEvent[];
}

/** افزودن روز به تاریخ (بدون تغییر تاریخ ورودی). */
function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * آیا این اشتراک در زمان `now` دسترسی paid دارد؟
 * trial تا پایان trial، active تا پایان دوره جاری و grace تا پایان مهلت مجاز است.
 */
export function hasPaidAccess(subscription: Subscription, now: Date): boolean {
  switch (subscription.status) {
    case 'trial':
      return subscription.trialEndsAt === null || subscription.trialEndsAt.getTime() > now.getTime();
    case 'active':
      return subscription.currentPeriodEnd === null || subscription.currentPeriodEnd.getTime() > now.getTime();
    case 'grace':
      return subscription.graceEndsAt === null || subscription.graceEndsAt.getTime() > now.getTime();
    default:
      return false;
  }
}

/** اعمال transitionهای زمانی لازم روی یک اشتراک. */
export function evaluateLifecycle(
  subscription: Subscription,
  now: Date,
  policy: LifecyclePolicy = {},
): LifecycleEvaluation {
  const graceDays = policy.graceDays ?? DEFAULT_GRACE_DAYS;
  const events: SubscriptionEvent[] = [];
  let current = subscription;

  if (
    current.status === 'trial' &&
    current.trialEndsAt !== null &&
    current.trialEndsAt.getTime() <= now.getTime()
  ) {
    current = transition(current, 'TRIAL_ENDED', { now });
    events.push('TRIAL_ENDED');
  }

  if (
    current.status === 'active' &&
    current.cancelAtPeriodEnd === true &&
    current.currentPeriodEnd !== null &&
    current.currentPeriodEnd.getTime() <= now.getTime()
  ) {
    current = transition(current, 'CANCEL_REQUESTED', { now });
    events.push('CANCEL_REQUESTED');
  }

  if (
    current.status === 'active' &&
    current.currentPeriodEnd !== null &&
    current.currentPeriodEnd.getTime() <= now.getTime()
  ) {
    current = transition(current, 'PAYMENT_FAILED', { now });
    current = { ...current, graceEndsAt: addDays(now, graceDays) };
    events.push('PAYMENT_FAILED');
  }

  if (
    (current.status === 'past_due' || current.status === 'grace') &&
    current.graceEndsAt !== null &&
    current.graceEndsAt.getTime() <= now.getTime()
  ) {
    current = transition(current, 'GRACE_ENDED', { now });
    events.push('GRACE_ENDED');
  }

  return { subscription: current, changed: events.length > 0, events };
}
