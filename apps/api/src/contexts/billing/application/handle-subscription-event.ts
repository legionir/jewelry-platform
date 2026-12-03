/**
 * Billing context — use case «اعمال رویداد اشتراک» (transition حالت).
 */

import type { SubscriptionEvent } from '../domain/subscription.js';
import { transition } from '../domain/subscription.js';
import {
  SubscriptionNotFoundError,
} from '../domain/errors.js';
import type {
  SubscriptionRepository,
  Clock,
} from './ports.js';

/** وابستگی‌های use case اعمال رویداد. */
export interface HandleSubscriptionEventDeps {
  subscriptionRepository: SubscriptionRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface HandleSubscriptionEventInput {
  subscriptionId: string;
  event: SubscriptionEvent;
  billingCycle?: 'monthly' | 'yearly';
}

/** خروجی use case. */
export interface HandleSubscriptionEventOutput {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  startedAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  trialEndsAt: Date | null;
  graceEndsAt: Date | null;
  canceledAt: Date | null;
  suspendedAt: Date | null;
  updatedAt: Date;
}

/** اجرای use case اعمال رویداد بر روی اشتراک. */
export async function handleSubscriptionEvent(
  deps: HandleSubscriptionEventDeps,
  input: HandleSubscriptionEventInput,
): Promise<HandleSubscriptionEventOutput> {
  const subscription = await deps.subscriptionRepository.findById(input.subscriptionId);
  if (subscription === null) {
    throw new SubscriptionNotFoundError(input.subscriptionId);
  }

  const updated = transition(subscription!, input.event, {
    now: deps.clock.now(),
    billingCycle: input.billingCycle ?? undefined,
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
    trialEndsAt: saved.trialEndsAt,
    graceEndsAt: saved.graceEndsAt,
    canceledAt: saved.canceledAt,
    suspendedAt: saved.suspendedAt,
    updatedAt: saved.updatedAt,
  };
}
