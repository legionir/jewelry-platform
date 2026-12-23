/**
 * تست‌های چرخه حیات اشتراک: انقضای trial/دوره/مهلت، enforce زمان‌محور و
 * دروازه اشتراک (subscription-gate) روی عملیات نوشتن سازمانی.
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from './infrastructure/in-memory.repositories.js';
import { evaluateLifecycle, hasPaidAccess } from './domain/lifecycle.js';
import {
  evaluateDueSubscriptions,
  evaluateSubscriptionForOrganization,
} from './application/evaluate-subscriptions.js';
import { enforceFeature } from './application/entitlement-enforcement.js';
import { SubscriptionInactiveError } from './domain/errors.js';
import type { Plan } from './domain/plan.js';
import type { Subscription } from './domain/subscription.js';
import type { Clock } from './application/ports.js';

function fixedClock(start: string): Clock & { advance(ms: number): void } {
  let current = new Date(start).getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-06-15T00:00:00Z');

function baseSubscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub-1',
    organizationId: 'org-1',
    planId: 'plan-1',
    status: 'active',
    startedAt: new Date('2026-06-01T00:00:00Z'),
    currentPeriodStart: new Date('2026-06-01T00:00:00Z'),
    currentPeriodEnd: new Date('2026-07-01T00:00:00Z'),
    trialEndsAt: null,
    graceEndsAt: null,
    canceledAt: null,
    suspendedAt: null,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-01T00:00:00Z'),
    ...overrides,
  };
}

const plan: Plan = {
  id: 'plan-1',
  code: 'pro',
  name: 'Pro',
  priceRial: 500000,
  billingCycle: 'monthly',
  trialDays: 14,
  isActive: true,
  features: ['maxUsers'],
  limits: { maxUsers: 10 },
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

describe('evaluateLifecycle / hasPaidAccess', () => {
  it('trial منقضی‌شده → expired و بدون دسترسی', () => {
    const sub = baseSubscription({
      status: 'trial',
      currentPeriodStart: null,
      currentPeriodEnd: null,
      trialEndsAt: new Date('2026-06-10T00:00:00Z'),
    });
    expect(hasPaidAccess(sub, NOW)).toBe(false);
    const result = evaluateLifecycle(sub, NOW);
    expect(result.changed).toBe(true);
    expect(result.subscription.status).toBe('expired');
    expect(result.events).toEqual(['TRIAL_ENDED']);
  });

  it('trial معتبر دسترسی دارد', () => {
    const sub = baseSubscription({
      status: 'trial',
      currentPeriodStart: null,
      currentPeriodEnd: null,
      trialEndsAt: new Date('2026-06-20T00:00:00Z'),
    });
    expect(hasPaidAccess(sub, NOW)).toBe(true);
    expect(evaluateLifecycle(sub, NOW).changed).toBe(false);
  });

  it('active با پایان دوره → past_due و graceEndsAt = now + 7 روز', () => {
    const sub = baseSubscription({ currentPeriodEnd: new Date('2026-06-14T00:00:00Z') });
    expect(hasPaidAccess(sub, NOW)).toBe(false);
    const result = evaluateLifecycle(sub, NOW);
    expect(result.subscription.status).toBe('past_due');
    expect(result.subscription.graceEndsAt?.toISOString()).toBe(
      new Date(NOW.getTime() + 7 * DAY).toISOString(),
    );
    expect(result.events).toEqual(['PAYMENT_FAILED']);
  });

  it('grace در مهلت مجاز است و پس از پایان مهلت suspended می‌شود', () => {
    const inGrace = baseSubscription({
      status: 'grace',
      currentPeriodEnd: new Date('2026-06-01T00:00:00Z'),
      graceEndsAt: new Date('2026-06-16T00:00:00Z'),
    });
    expect(hasPaidAccess(inGrace, NOW)).toBe(true);
    expect(evaluateLifecycle(inGrace, NOW).changed).toBe(false);

    const ended = baseSubscription({
      status: 'grace',
      graceEndsAt: new Date('2026-06-10T00:00:00Z'),
    });
    expect(hasPaidAccess(ended, NOW)).toBe(false);
    const result = evaluateLifecycle(ended, NOW);
    expect(result.subscription.status).toBe('suspended');
    expect(result.subscription.suspendedAt?.toISOString()).toBe(NOW.toISOString());
  });

  it('past_due با مهلت تمام‌شده → suspended', () => {
    const sub = baseSubscription({
      status: 'past_due',
      graceEndsAt: new Date('2026-06-12T00:00:00Z'),
    });
    expect(evaluateLifecycle(sub, NOW).subscription.status).toBe('suspended');
  });

  it('past_due بدون graceEndsAt و active معتبر تغییری نمی‌کنند', () => {
    const pastDue = baseSubscription({ status: 'past_due' });
    expect(evaluateLifecycle(pastDue, NOW).changed).toBe(false);
    const active = baseSubscription();
    expect(evaluateLifecycle(active, NOW).changed).toBe(false);
  });
});

describe('evaluateDueSubscriptions', () => {
  it('فقط اشتراک‌های سررسیدشده را به‌روزرسانی می‌کند و idempotent است', async () => {
    const subscriptionRepository = new InMemorySubscriptionRepository();
    const clock = fixedClock('2026-06-15T00:00:00Z');
    const dueTrial = baseSubscription({
      id: 'sub-trial',
      organizationId: 'org-trial',
      status: 'trial',
      trialEndsAt: new Date('2026-06-01T00:00:00Z'),
    });
    const dueActive = baseSubscription({
      id: 'sub-active',
      organizationId: 'org-active',
      currentPeriodEnd: new Date('2026-06-10T00:00:00Z'),
    });
    const healthy = baseSubscription({ id: 'sub-ok', organizationId: 'org-ok' });
    await subscriptionRepository.create(dueTrial);
    await subscriptionRepository.create(dueActive);
    await subscriptionRepository.create(healthy);

    const first = await evaluateDueSubscriptions({ subscriptionRepository, clock });
    expect(first.evaluated).toBe(2);
    expect(first.updated).toBe(2);
    expect(first.expired).toBe(1);
    expect((await subscriptionRepository.findById('sub-trial'))?.status).toBe('expired');
    expect((await subscriptionRepository.findById('sub-active'))?.status).toBe('past_due');
    expect((await subscriptionRepository.findById('sub-ok'))?.status).toBe('active');

    const second = await evaluateDueSubscriptions({ subscriptionRepository, clock });
    expect(second.evaluated).toBe(0);
    expect(second.updated).toBe(0);
  });

  it('evaluateSubscriptionForOrganization اشتراک سررسیدشده سازمان را اصلاح می‌کند', async () => {
    const subscriptionRepository = new InMemorySubscriptionRepository();
    const clock = fixedClock('2026-06-15T00:00:00Z');
    await subscriptionRepository.create(
      baseSubscription({ currentPeriodEnd: new Date('2026-06-01T00:00:00Z') }),
    );
    const result = await evaluateSubscriptionForOrganization(
      { subscriptionRepository, clock },
      'org-1',
    );
    expect(result.changed).toBe(true);
    expect(result.subscription?.status).toBe('past_due');
  });
});

describe('enforceFeature زمان‌محور', () => {
  function makeDeps(sub: Subscription, clock: Clock) {
    const planRepository = new InMemoryPlanRepository();
    const subscriptionRepository = new InMemorySubscriptionRepository();
    return { planRepository, subscriptionRepository, clock, seed: async () => {
      await planRepository.create(plan);
      await subscriptionRepository.create(sub);
    } };
  }

  it('active با دوره گذشته → SubscriptionInactiveError', async () => {
    const clock = fixedClock('2026-06-15T00:00:00Z');
    const seeded = makeDeps(
      baseSubscription({ currentPeriodEnd: new Date('2026-06-10T00:00:00Z') }),
      clock,
    );
    await seeded.seed();
    await expect(enforceFeature(seeded, 'org-1', 'maxUsers')).rejects.toThrow(
      SubscriptionInactiveError,
    );
  });

  it('grace در مهلت مجاز است و پس از مهلت مسدود', async () => {
    const clock = fixedClock('2026-06-15T00:00:00Z');
    const seeded = makeDeps(
      baseSubscription({ status: 'grace', graceEndsAt: new Date('2026-06-16T00:00:00Z') }),
      clock,
    );
    await seeded.seed();
    await expect(enforceFeature(seeded, 'org-1', 'maxUsers')).resolves.toBeUndefined();
    clock.advance(2 * DAY);
    await expect(enforceFeature(seeded, 'org-1', 'maxUsers')).rejects.toThrow(
      SubscriptionInactiveError,
    );
  });

  it('trial منقضی‌شده مسدود است', async () => {
    const clock = fixedClock('2026-06-15T00:00:00Z');
    const seeded = makeDeps(
      baseSubscription({ status: 'trial', trialEndsAt: new Date('2026-06-10T00:00:00Z') }),
      clock,
    );
    await seeded.seed();
    await expect(enforceFeature(seeded, 'org-1', 'maxUsers')).rejects.toThrow(
      SubscriptionInactiveError,
    );
  });
});
