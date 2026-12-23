/**
 * Billing context — entity اشتراک و ماشین حالت (state machine).
 *
 * وضعیت‌ها: trial, active, past_due, grace, suspended, canceled, expired
 * رویدادها: PAYMENT_SUCCEEDED, PAYMENT_FAILED, TRIAL_ENDED, GRACE_ENDED,
 *           CANCEL_REQUESTED, REACTIVATE_REQUESTED, PERIOD_RENEWED
 */

import type { BillingCycle } from './plan.js';
import { InvalidTransitionError } from './errors.js';

/** وضعیت چرخه حیات اشتراک. */
export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'grace'
  | 'suspended'
  | 'canceled'
  | 'expired';

/** رویدادهای قابل Apply بر روی اشتراک. */
export type SubscriptionEvent =
  | 'PAYMENT_SUCCEEDED'
  | 'PAYMENT_FAILED'
  | 'TRIAL_ENDED'
  | 'GRACE_ENDED'
  | 'CANCEL_REQUESTED'
  | 'REACTIVATE_REQUESTED'
  | 'PERIOD_RENEWED';

/** entity اشتراک. */
export interface Subscription {
  readonly id: string;
  readonly organizationId: string;
  readonly planId: string;
  readonly status: SubscriptionStatus;
  readonly startedAt: Date | null;
  readonly currentPeriodStart: Date | null;
  readonly currentPeriodEnd: Date | null;
  readonly trialEndsAt: Date | null;
  readonly graceEndsAt: Date | null;
  readonly canceledAt: Date | null;
  readonly suspendedAt: Date | null;
  /**
   * لغو در پایان دوره جاری: دسترسی تا currentPeriodEnd باز است و پس از آن
   * اشتراک canceled می‌شود (بدون ورود به past_due/grace).
   */
  readonly cancelAtPeriodEnd?: boolean;
  /**
   * قیمت قفل‌شدهٔ پلن (ریال) در شروع دوره؛ مبنای فاکتور تمدید و محاسبه
   * مابه‌التفاوت تغییر پلن. تغییر قیمت پلن روی اشتراک موجود اثر ندارد.
   */
  readonly priceRial?: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** ورودی ساخت اشتراک. */
export interface CreateSubscriptionInput {
  id: string;
  organizationId: string;
  planId: string;
  startAsTrial?: boolean;
  startedAt?: Date;
  trialEndsAt?: Date;
  currentPeriodStart?: Date;
  currentPeriodEnd?: Date;
  createdAt?: Date;
}

/** گزینه‌های transition. */
export interface TransitionOptions {
  now: Date;
  billingCycle?: BillingCycle | undefined;
}

/** فهرست مقادیر مجاز وضعیت. */
export const SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = [
  'trial',
  'active',
  'past_due',
  'grace',
  'suspended',
  'canceled',
  'expired',
];

/** فهرست رویدادهای مجاز. */
export const SUBSCRIPTION_EVENTS: readonly SubscriptionEvent[] = [
  'PAYMENT_SUCCEEDED',
  'PAYMENT_FAILED',
  'TRIAL_ENDED',
  'GRACE_ENDED',
  'CANCEL_REQUESTED',
  'REACTIVATE_REQUESTED',
  'PERIOD_RENEWED',
];

/** نقشه transition مجاز: از وضعیت → رویداد → وضعیت مقصد (null = مجاز نیست). */
const TRANSITIONS: Record<
  SubscriptionStatus,
  Record<SubscriptionEvent, SubscriptionStatus | null>
> = {
  trial: {
    PAYMENT_SUCCEEDED: 'active',
    CANCEL_REQUESTED: 'canceled',
    TRIAL_ENDED: 'expired',
    PAYMENT_FAILED: null,
    GRACE_ENDED: null,
    REACTIVATE_REQUESTED: null,
    PERIOD_RENEWED: null,
  },
  active: {
    PAYMENT_FAILED: 'past_due',
    CANCEL_REQUESTED: 'canceled',
    PAYMENT_SUCCEEDED: 'active',
    PERIOD_RENEWED: 'active',
    TRIAL_ENDED: null,
    GRACE_ENDED: null,
    REACTIVATE_REQUESTED: null,
  },
  past_due: {
    PAYMENT_SUCCEEDED: 'active',
    PAYMENT_FAILED: 'grace',
    CANCEL_REQUESTED: 'canceled',
    TRIAL_ENDED: null,
    // پایان مهلت (graceEndsAt) در past_due هم به تعلیق منتهی می‌شود.
    GRACE_ENDED: 'suspended',
    REACTIVATE_REQUESTED: null,
    PERIOD_RENEWED: null,
  },
  grace: {
    PAYMENT_SUCCEEDED: 'active',
    GRACE_ENDED: 'suspended',
    CANCEL_REQUESTED: 'canceled',
    PAYMENT_FAILED: null,
    TRIAL_ENDED: null,
    REACTIVATE_REQUESTED: null,
    PERIOD_RENEWED: null,
  },
  suspended: {
    REACTIVATE_REQUESTED: 'active',
    CANCEL_REQUESTED: 'canceled',
    PAYMENT_SUCCEEDED: null,
    PAYMENT_FAILED: null,
    TRIAL_ENDED: null,
    GRACE_ENDED: null,
    PERIOD_RENEWED: null,
  },
  canceled: {
    REACTIVATE_REQUESTED: 'active',
    PAYMENT_SUCCEEDED: null,
    PAYMENT_FAILED: null,
    TRIAL_ENDED: null,
    GRACE_ENDED: null,
    CANCEL_REQUESTED: null,
    PERIOD_RENEWED: null,
  },
  expired: {
    // حالت پایانی — هیچ transitionی مجاز نیست
    PAYMENT_SUCCEEDED: null,
    PAYMENT_FAILED: null,
    TRIAL_ENDED: null,
    GRACE_ENDED: null,
    CANCEL_REQUESTED: null,
    REACTIVATE_REQUESTED: null,
    PERIOD_RENEWED: null,
  },
};

/** آیا transition از وضعیت `from` با رویداد `event` مجاز است؟ */
export function isValidTransition(
  from: SubscriptionStatus,
  event: SubscriptionEvent,
): boolean {
  return TRANSITIONS[from]?.[event] !== null;
}

/**
 * اعمال transition روی اشتراک. فقط transitionهای مجاز را انجام می‌دهد؛
 * برای transition نامعتبر InvalidTransitionError می‌پرتابد.
 *
 * - PERIOD_RENEWED: currentPeriodStart/End را به جلو می‌برد.
 * - PAYMENT_SUCCEEDED از trial/past_due/grace/suspended/canceled: دوره جدید شروع می‌شود.
 * - PAYMENT_FAILED از past_due: وارد دوره مهلت (grace) می‌شود.
 */
export function transition(
  subscription: Subscription,
  event: SubscriptionEvent,
  options: TransitionOptions,
): Subscription {
  const to = TRANSITIONS[subscription.status]?.[event] ?? null;
  if (to === null) {
    throw new InvalidTransitionError(subscription.status, to, event);
  }

  const { now, billingCycle } = options;
  const cycle: BillingCycle = billingCycle ?? 'monthly';

  const updated: Subscription = {
    ...subscription,
    status: to,
    updatedAt: now,
  };

  switch (event) {
    case 'PAYMENT_SUCCEEDED':
      if (
        subscription.status === 'trial' ||
        subscription.status === 'past_due' ||
        subscription.status === 'grace' ||
        subscription.status === 'suspended' ||
        subscription.status === 'canceled'
      ) {
        return {
          ...updated,
          startedAt: subscription.startedAt ?? now,
          currentPeriodStart: now,
          currentPeriodEnd: addPeriodEnd(now, cycle),
          trialEndsAt: null,
          graceEndsAt: null,
          suspendedAt: null,
          canceledAt: null,
          cancelAtPeriodEnd: false,
        };
      }
      return updated;

    case 'PAYMENT_FAILED':
      if (subscription.status === 'past_due') {
        return { ...updated, graceEndsAt: addDays(now, 7) };
      }
      return updated;

    case 'TRIAL_ENDED':
      return { ...updated, trialEndsAt: now };

    case 'GRACE_ENDED':
      return { ...updated, suspendedAt: now };

    case 'CANCEL_REQUESTED':
      return { ...updated, canceledAt: now };

    case 'REACTIVATE_REQUESTED':
      return {
        ...updated,
        startedAt: subscription.startedAt ?? now,
        currentPeriodStart: now,
        currentPeriodEnd: addPeriodEnd(now, cycle),
        canceledAt: null,
        suspendedAt: null,
        graceEndsAt: null,
        cancelAtPeriodEnd: false,
      };

    case 'PERIOD_RENEWED':
      if (subscription.currentPeriodEnd !== null) {
        return {
          ...updated,
          currentPeriodStart: subscription.currentPeriodEnd,
          currentPeriodEnd: addPeriodEnd(subscription.currentPeriodEnd, cycle),
        };
      }
      return {
        ...updated,
        currentPeriodStart: now,
        currentPeriodEnd: addPeriodEnd(now, cycle),
      };
  }
}

/**
 * فعال/غیرفعال کردن «لغو در پایان دوره». فقط برای اشتراک‌های در حال استفاده
 * (trial/active/past_due/grace) مجاز است.
 */
export function setCancelAtPeriodEnd(
  subscription: Subscription,
  value: boolean,
  now: Date,
): Subscription {
  const allowed: readonly SubscriptionStatus[] = ['trial', 'active', 'past_due', 'grace'];
  if (!allowed.includes(subscription.status)) {
    throw new InvalidTransitionError(subscription.status, subscription.status, 'CANCEL_AT_PERIOD_END');
  }
  return { ...subscription, cancelAtPeriodEnd: value, updatedAt: now };
}

function addPeriodEnd(start: Date, cycle: BillingCycle): Date {
  const end = new Date(start);
  if (cycle === 'yearly') {
    end.setFullYear(end.getFullYear() + 1);
  } else {
    end.setMonth(end.getMonth() + 1);
  }
  return end;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
