/**
 * Billing context — use case «لغو اشتراک» (CANCEL_REQUESTED).
 */

import { transition } from '../domain/subscription.js';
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
}

/** خروجی use case. */
export interface CancelSubscriptionOutput {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  canceledAt: Date | null;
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

  const updated = transition(subscription, 'CANCEL_REQUESTED', {
    now: deps.clock.now(),
  });

  const saved = await deps.subscriptionRepository.update(updated);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    planId: saved.planId,
    status: saved.status,
    canceledAt: saved.canceledAt,
    updatedAt: saved.updatedAt,
  };
}
