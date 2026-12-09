/**
 * تست‌های context billing با repositoryهای in-memory.
 * تمرکز اصلی روی ماشین حالت اشتراک (state machine).
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from './infrastructure/in-memory.repositories.js';
import { createPlanUseCase } from './application/create-plan.js';
import { createSubscriptionUseCase } from './application/create-subscription.js';
import { handleSubscriptionEvent } from './application/handle-subscription-event.js';
import { uuidGenerator } from './application/ports.js';
import type { Clock } from './application/ports.js';
import {
  InvalidTransitionError,
  InvalidPlanConfigError,
} from './domain/errors.js';
import type { SubscriptionEvent } from './domain/subscription.js';

const idGenerator = uuidGenerator;

function makeDeps() {
  const planRepository = new InMemoryPlanRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  return { planRepository, subscriptionRepository };
}

const baseTime = new Date('2026-01-01T00:00:00Z');

function fixedClock(now: Date): Clock {
  return { now: () => new Date(now.getTime()) };
}

async function createPlan(deps: ReturnType<typeof makeDeps>, overrides: Record<string, unknown> = {}) {
  return createPlanUseCase(
    {
      planRepository: deps.planRepository,
      idGenerator,
      clock: fixedClock(baseTime),
    },
    {
      code: 'plan-starter',
      name: 'Starter Plan',
      priceRial: 100000,
      billingCycle: 'monthly',
      trialDays: 14,
      features: ['maxUsers', 'maxLocations', 'maxSkus', 'maxMonthlyOrders'],
      limits: { maxUsers: 5, maxLocations: 2, maxSkus: 100, maxMonthlyOrders: 500 },
      ...overrides,
    },
  );
}

async function createSubscription(
  deps: ReturnType<typeof makeDeps>,
  planId: string,
  startAsTrial = true,
) {
  return createSubscriptionUseCase(
    {
      planRepository: deps.planRepository,
      subscriptionRepository: deps.subscriptionRepository,
      idGenerator,
      clock: fixedClock(baseTime),
    },
    { organizationId: 'org-1', planId, startAsTrial },
  );
}

async function handleEvent(
  deps: ReturnType<typeof makeDeps>,
  subscriptionId: string,
  event: SubscriptionEvent,
  now: Date,
  billingCycle?: 'monthly' | 'yearly' | undefined,
) {
  const input: { subscriptionId: string; event: SubscriptionEvent; billingCycle?: 'monthly' | 'yearly' } = {
    subscriptionId,
    event,
  };
  if (billingCycle !== undefined) {
    input.billingCycle = billingCycle;
  }
  return handleSubscriptionEvent(
    {
      subscriptionRepository: deps.subscriptionRepository,
      clock: fixedClock(now),
    },
    input,
  );
}

describe('createPlanUseCase', () => {
  it('پلن با پیکربندی معتبر می‌سازد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);

    expect(plan.code).toBe('plan-starter');
    expect(plan.priceRial).toBe(100000);
    expect(plan.billingCycle).toBe('monthly');
    expect(plan.trialDays).toBe(14);
    expect(plan.isActive).toBe(true);
    expect(plan.features).toContain('maxUsers');
  });

  it('priceRial منفی خطای InvalidPlanConfigError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      createPlan(deps, { priceRial: -1 }),
    ).rejects.toThrow(InvalidPlanConfigError);
  });

  it('priceRial float خطای InvalidPlanConfigError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      createPlan(deps, { priceRial: 100.5 }),
    ).rejects.toThrow(InvalidPlanConfigError);
  });

  it('billingCycle نامعتبر خطای InvalidPlanConfigError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      createPlan(deps, { billingCycle: 'weekly' as 'monthly' | 'yearly' }),
    ).rejects.toThrow(InvalidPlanConfigError);
  });

  it('limit منفی خطای InvalidPlanConfigError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      createPlan(deps, { limits: { maxUsers: -1 } }),
    ).rejects.toThrow(InvalidPlanConfigError);
  });
});

describe('subscription state machine — valid transitions', () => {
  it('trial → active با PAYMENT_SUCCEEDED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);
    expect(sub.status).toBe('trial');

    const updated = await handleEvent(deps, sub.id, 'PAYMENT_SUCCEEDED', new Date('2026-01-15T00:00:00Z'));
    expect(updated.status).toBe('active');
    expect(updated.startedAt).not.toBeNull();
    expect(updated.currentPeriodStart).not.toBeNull();
    expect(updated.currentPeriodEnd).not.toBeNull();
    expect(updated.trialEndsAt).toBeNull();
  });

  it('trial → canceled با CANCEL_REQUESTED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);

    const updated = await handleEvent(deps, sub.id, 'CANCEL_REQUESTED', new Date('2026-01-05T00:00:00Z'));
    expect(updated.status).toBe('canceled');
    expect(updated.canceledAt).not.toBeNull();
  });

  it('trial → expired با TRIAL_ENDED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);

    const updated = await handleEvent(deps, sub.id, 'TRIAL_ENDED', new Date('2026-01-15T00:00:00Z'));
    expect(updated.status).toBe('expired');
    expect(updated.trialEndsAt).not.toBeNull();
  });

  it('active → past_due با PAYMENT_FAILED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);

    const updated = await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));
    expect(updated.status).toBe('past_due');
  });

  it('active → canceled با CANCEL_REQUESTED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);

    const updated = await handleEvent(deps, sub.id, 'CANCEL_REQUESTED', new Date('2026-02-01T00:00:00Z'));
    expect(updated.status).toBe('canceled');
    expect(updated.canceledAt).not.toBeNull();
  });

  it('past_due → active با PAYMENT_SUCCEEDED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'PAYMENT_SUCCEEDED', new Date('2026-02-05T00:00:00Z'));
    expect(updated.status).toBe('active');
    expect(updated.currentPeriodStart).not.toBeNull();
    expect(updated.currentPeriodEnd).not.toBeNull();
  });

  it('past_due → grace با PAYMENT_FAILED (دوباره)', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-08T00:00:00Z'));
    expect(updated.status).toBe('grace');
    expect(updated.graceEndsAt).not.toBeNull();
  });

  it('grace → active با PAYMENT_SUCCEEDED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-08T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'PAYMENT_SUCCEEDED', new Date('2026-02-10T00:00:00Z'));
    expect(updated.status).toBe('active');
    expect(updated.graceEndsAt).toBeNull();
  });

  it('grace → suspended با GRACE_ENDED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-08T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'GRACE_ENDED', new Date('2026-02-15T00:00:00Z'));
    expect(updated.status).toBe('suspended');
    expect(updated.suspendedAt).not.toBeNull();
  });

  it('suspended → active با REACTIVATE_REQUESTED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-08T00:00:00Z'));
    await handleEvent(deps, sub.id, 'GRACE_ENDED', new Date('2026-02-15T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'REACTIVATE_REQUESTED', new Date('2026-02-20T00:00:00Z'), 'monthly');
    expect(updated.status).toBe('active');
    expect(updated.suspendedAt).toBeNull();
    expect(updated.canceledAt).toBeNull();
  });

  it('suspended → canceled با CANCEL_REQUESTED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-01T00:00:00Z'));
    await handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-02-08T00:00:00Z'));
    await handleEvent(deps, sub.id, 'GRACE_ENDED', new Date('2026-02-15T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'CANCEL_REQUESTED', new Date('2026-02-20T00:00:00Z'));
    expect(updated.status).toBe('canceled');
    expect(updated.canceledAt).not.toBeNull();
  });

  it('canceled → active با REACTIVATE_REQUESTED', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);
    await handleEvent(deps, sub.id, 'CANCEL_REQUESTED', new Date('2026-01-05T00:00:00Z'));

    const updated = await handleEvent(deps, sub.id, 'REACTIVATE_REQUESTED', new Date('2026-01-10T00:00:00Z'), 'monthly');
    expect(updated.status).toBe('active');
    expect(updated.canceledAt).toBeNull();
  });

  it('PERIOD_RENEWED currentPeriodStart/End را به جلو می‌برد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);
    const firstEnd = sub.currentPeriodEnd!;

    const updated = await handleEvent(deps, sub.id, 'PERIOD_RENEWED', firstEnd, 'monthly');
    expect(updated.status).toBe('active');
    expect(updated.currentPeriodStart).toEqual(firstEnd);
    expect(updated.currentPeriodEnd!.getTime()).toBeGreaterThan(firstEnd.getTime());
  });
});

describe('subscription state machine — invalid transitions', () => {
  it('canceled → past_due با PAYMENT_FAILED خطا می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);
    await handleEvent(deps, sub.id, 'CANCEL_REQUESTED', new Date('2026-01-05T00:00:00Z'));

    await expect(
      handleEvent(deps, sub.id, 'PAYMENT_FAILED', new Date('2026-01-10T00:00:00Z')),
    ).rejects.toThrow(InvalidTransitionError);
  });

  it('trial → suspended با GRACE_ENDED خطا می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);

    await expect(
      handleEvent(deps, sub.id, 'GRACE_ENDED', new Date('2026-01-15T00:00:00Z')),
    ).rejects.toThrow(InvalidTransitionError);
  });

  it('expired → active با REACTIVATE_REQUESTED خطا می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, true);
    await handleEvent(deps, sub.id, 'TRIAL_ENDED', new Date('2026-01-15T00:00:00Z'));

    await expect(
      handleEvent(deps, sub.id, 'REACTIVATE_REQUESTED', new Date('2026-01-20T00:00:00Z')),
    ).rejects.toThrow(InvalidTransitionError);
  });

  it('active → suspended با GRACE_ENDED خطا می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const sub = await createSubscription(deps, plan.id, false);

    await expect(
      handleEvent(deps, sub.id, 'GRACE_ENDED', new Date('2026-02-01T00:00:00Z')),
    ).rejects.toThrow(InvalidTransitionError);
  });
});

describe('entitlement', () => {
  it('feature مجاز allowed=true و limitValue را برمی‌گرداند', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    const { entitlementFor } = await import('./domain/plan.js');
    const ent = entitlementFor('maxUsers', plan as any);
    expect(ent.allowed).toBe(true);
    expect(ent.limitValue).toBe(5);
  });

  it('feature غیرمجاز allowed=false می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps, { features: [] });
    const { entitlementFor } = await import('./domain/plan.js');
    const ent = entitlementFor('maxUsers', plan as any);
    expect(ent.allowed).toBe(false);
    expect(ent.limitValue).toBeUndefined();
  });
});
