/**
 * Billing context — use case «فعال‌سازی مجدد اشتراک» (REACTIVATE_REQUESTED).
 */

import { transition } from '../domain/subscription.js';
import { SubscriptionNotFoundError } from '../domain/errors.js';
import type {
  SubscriptionRepository,
  Clock,
} from './ports.js';

/** وابستگی‌های use case فعال‌سازی مجدد. */
export interface ReactivateSubscriptionDeps {
  subscriptionRepository: SubscriptionRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface ReactivateSubscriptionInput {
  subscriptionId: string;
  billingCycle?: 'monthly' | 'yearly';
}

/** خروجی use case. */
export interface ReactivateSubscriptionOutput {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  startedAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  updatedAt: Date;
}

/** اجرای use case فعال‌سازی مجدد اشتراک. */
export async function reactivateSubscription(
  deps: ReactivateSubscriptionDeps,
  input: ReactivateSubscriptionInput,
): Promise<ReactivateSubscriptionOutput> {
  const subscription = await deps.subscriptionRepository.findById(input.subscriptionId);
  if (subscription === null) {
    throw new SubscriptionNotFoundError(input.subscriptionId);
  }

  const updated = transition(subscription, 'REACTIVATE_REQUESTED', {
    now: deps.clock.now(),
    billingCycle: input.billingCycle,
  });

  const saved = await deps.subscriptionRepository.update(updated);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    planId: saved.planId,
    status: saved.status,
    startedAt: saved.startedAt,
    currentPeriodStart: saved.currentPeriodStart,
    currentPeriodEnd: saved.currentPeriodEnd,
    updatedAt: saved.updatedAt,
  };
}
