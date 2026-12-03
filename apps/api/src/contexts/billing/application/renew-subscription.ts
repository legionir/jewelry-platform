/**
 * Billing context — use case «تمدید دوره اشتراک» (PERIOD_RENEWED).
 */

import { transition } from '../domain/subscription.js';
import { SubscriptionNotFoundError } from '../domain/errors.js';
import type {
  SubscriptionRepository,
  Clock,
} from './ports.js';

/** وابستگی‌های use case تمدید اشتراک. */
export interface RenewSubscriptionDeps {
  subscriptionRepository: SubscriptionRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface RenewSubscriptionInput {
  subscriptionId: string;
  billingCycle?: 'monthly' | 'yearly';
}

/** خروجی use case. */
export interface RenewSubscriptionOutput {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  updatedAt: Date;
}

/** اجرای use case تمدید دوره اشتراک. */
export async function renewSubscription(
  deps: RenewSubscriptionDeps,
  input: RenewSubscriptionInput,
): Promise<RenewSubscriptionOutput> {
  const subscription = await deps.subscriptionRepository.findById(input.subscriptionId);
  if (subscription === null) {
    throw new SubscriptionNotFoundError(input.subscriptionId);
  }

  const updated = transition(subscription, 'PERIOD_RENEWED', {
    now: deps.clock.now(),
    billingCycle: input.billingCycle,
  });

  const saved = await deps.subscriptionRepository.update(updated);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    planId: saved.planId,
    status: saved.status,
    currentPeriodStart: saved.currentPeriodStart,
    currentPeriodEnd: saved.currentPeriodEnd,
    updatedAt: saved.updatedAt,
  };
}
