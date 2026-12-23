/**
 * Billing context — use case «ساخت اشتراک» (شروع trial یا active).
 */

import {
  PlanNotFoundError,
  PlanInactiveError,
} from '../domain/errors.js';
import type {
  Subscription,
  SubscriptionStatus,
} from '../domain/subscription.js';
import type {
  PlanRepository,
  SubscriptionRepository,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case ساخت اشتراک. */
export interface CreateSubscriptionDeps {
  planRepository: PlanRepository;
  subscriptionRepository: SubscriptionRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateSubscriptionInput {
  organizationId: string;
  planId: string;
  /** اگر true باشد اشتراک در حالت trial شروع می‌شود. */
  startAsTrial?: boolean;
}

/** خروجی use case. */
export interface CreateSubscriptionOutput {
  id: string;
  organizationId: string;
  planId: string;
  status: SubscriptionStatus;
  startedAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  trialEndsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** اجرای use case ساخت اشتراک. */
export async function createSubscriptionUseCase(
  deps: CreateSubscriptionDeps,
  input: CreateSubscriptionInput,
): Promise<CreateSubscriptionOutput> {
  const plan = await deps.planRepository.findById(input.planId);
  if (plan === null) {
    throw new PlanNotFoundError(input.planId);
  }
  if (!plan.isActive) {
    throw new PlanInactiveError(plan.code);
  }

  const now = deps.clock.now();
  const startAsTrial = input.startAsTrial ?? true;
  const status: SubscriptionStatus = startAsTrial ? 'trial' : 'active';

  const trialEndsAt = startAsTrial
    ? new Date(now.getTime() + plan.trialDays * 24 * 60 * 60 * 1000)
    : null;

  const subscription: Subscription = {
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    planId: input.planId,
    status,
    startedAt: now,
    currentPeriodStart: startAsTrial ? null : now,
    currentPeriodEnd: startAsTrial ? null : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    trialEndsAt,
    graceEndsAt: null,
    canceledAt: null,
    suspendedAt: null,
    cancelAtPeriodEnd: false,
    priceRial: plan.priceRial,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await deps.subscriptionRepository.create(subscription);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    planId: saved.planId,
    status: saved.status,
    startedAt: saved.startedAt,
    currentPeriodStart: saved.currentPeriodStart,
    currentPeriodEnd: saved.currentPeriodEnd,
    trialEndsAt: saved.trialEndsAt,
    createdAt: saved.createdAt,
    updatedAt: saved.updatedAt,
  };
}
