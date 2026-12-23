/**
 * Billing context — use case «خواندن اشتراک».
 */

import { SubscriptionNotFoundError } from '../domain/errors.js';
import type { SubscriptionRepository } from './ports.js';

/** وابستگی‌های use case خواندن اشتراک. */
export interface GetSubscriptionDeps {
  subscriptionRepository: SubscriptionRepository;
}

/** خروجی use case. */
export type GetSubscriptionOutput = {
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
  cancelAtPeriodEnd: boolean;
  priceRial: number | null;
  createdAt: Date;
  updatedAt: Date;
};

/** اجرای use case خواندن اشتراک با شناسه. */
export async function getSubscription(
  deps: GetSubscriptionDeps,
  id: string,
): Promise<GetSubscriptionOutput> {
  const subscription = await deps.subscriptionRepository.findById(id);
  if (subscription === null) {
    throw new SubscriptionNotFoundError(id);
  }
  return {
    id: subscription.id,
    organizationId: subscription.organizationId,
    planId: subscription.planId,
    status: subscription.status,
    startedAt: subscription.startedAt,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    graceEndsAt: subscription.graceEndsAt,
    canceledAt: subscription.canceledAt,
    suspendedAt: subscription.suspendedAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd === true,
    priceRial: subscription.priceRial ?? null,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}

/** اجرای use case خواندن اشتراک یک سازمان. */
export async function getSubscriptionByOrganization(
  deps: GetSubscriptionDeps,
  organizationId: string,
): Promise<GetSubscriptionOutput | null> {
  const subscription = await deps.subscriptionRepository.findByOrganization(organizationId);
  if (subscription === null) {
    return null;
  }
  return {
    id: subscription.id,
    organizationId: subscription.organizationId,
    planId: subscription.planId,
    status: subscription.status,
    startedAt: subscription.startedAt,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    graceEndsAt: subscription.graceEndsAt,
    canceledAt: subscription.canceledAt,
    suspendedAt: subscription.suspendedAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd === true,
    priceRial: subscription.priceRial ?? null,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}
