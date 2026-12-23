/**
 * Billing context — use case «لغو اشتراک» (CANCEL_REQUESTED).
 */

import { setCancelAtPeriodEnd, transition } from '../domain/subscription.js';
import { SubscriptionNotFoundError } from '../domain/errors.js';
import type {
  SubscriptionRepository,
  Clock,
} from './ports.js';

/** وابستگی‌های use case لغو اشتراک. */
export interface CancelSubscriptionDeps {
  subscriptionRepository: SubscriptionRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface CancelSubscriptionInput {
  subscriptionId: string;
  /**
   * اگر true باشد، اشتراک فقط در پایان دورهٔ جاری لغو می‌شود و دسترسی تا آن
   * زمان (و مهلت grace در صورت وجود) باز می‌ماند.
   */
  atPeriodEnd?: boolean;
}

/** خروجی use case. */
export interface CancelSubscriptionOutput {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  canceledAt: Date | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
  updatedAt: Date;
}

/** اجرای use case لغو اشتراک. */
export async function cancelSubscription(
  deps: CancelSubscriptionDeps,
  input: CancelSubscriptionInput,
): Promise<CancelSubscriptionOutput> {
  const subscription = await deps.subscriptionRepository.findById(input.subscriptionId);
  if (subscription === null) {
    throw new SubscriptionNotFoundError(input.subscriptionId);
  }

  const now = deps.clock.now();
  const atPeriodEnd = input.atPeriodEnd === true;
  let updated;
  if (atPeriodEnd) {
    if (subscription.cancelAtPeriodEnd === true) {
      updated = subscription;
    } else if (subscription.status === 'active' && subscription.currentPeriodEnd !== null) {
      updated = setCancelAtPeriodEnd(subscription, true, now);
    } else {
      updated = transition(subscription, 'CANCEL_REQUESTED', { now });
    }
  } else {
    updated = transition(subscription, 'CANCEL_REQUESTED', { now });
  }

  const saved = await deps.subscriptionRepository.update(updated);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    planId: saved.planId,
    status: saved.status,
    canceledAt: saved.canceledAt,
    cancelAtPeriodEnd: saved.cancelAtPeriodEnd === true,
    currentPeriodEnd: saved.currentPeriodEnd,
    updatedAt: saved.updatedAt,
  };
}
