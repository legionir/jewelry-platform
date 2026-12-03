/**
 * تست‌های enforce حق دسترسی (entitlement enforcement) در لایه application.
 *
 * پوشش:
 * - hasFeature / getLimit برای پلن با feature/limit مشخص.
 * - assertFeature: feature موجود pass، ناموجود FeatureNotEntitledError.
 * - assertWithinLimit: استفاده زیر limit pass، در/بالای limit LimitExceededError،
 *   limit نامحدود (null) همیشه pass.
 * - enforceFeature / enforceLimit با اشتراک فعال pass، با suspended/canceled
 *   SubscriptionInactiveError.
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from './infrastructure/in-memory.repositories.js';
import {
  enforceFeature,
  enforceLimit,
} from './application/entitlement-enforcement.js';
import {
  FeatureNotEntitledError,
  LimitExceededError,
  SubscriptionInactiveError,
} from './domain/errors.js';
import { hasFeature, getLimit, assertFeature, assertWithinLimit } from './domain/entitlement.js';
import type { SubscriptionStatus } from './domain/subscription.js';
import { systemClock, uuidGenerator } from './application/ports.js';

const clock = systemClock;
const idGenerator = uuidGenerator;

function makeDeps() {
  const planRepository = new InMemoryPlanRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  return { planRepository, subscriptionRepository };
}

async function createPlan(deps: ReturnType<typeof makeDeps>, overrides: Record<string, unknown> = {}) {
  const { createPlanUseCase } = await import('./application/create-plan.js');
  return createPlanUseCase(
    {
      planRepository: deps.planRepository,
      idGenerator,
      clock,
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
  status: SubscriptionStatus = 'active',
) {
  const { createSubscriptionUseCase } = await import('./application/create-subscription.js');
  return createSubscriptionUseCase(
    {
      planRepository: deps.planRepository,
      subscriptionRepository: deps.subscriptionRepository,
      idGenerator,
      clock,
    },
    {
      organizationId: 'org-1',
      planId,
      startAsTrial: status === 'trial',
    },
  ).then(async (sub) => {
    // تغییر وضعیت به هر status دلخواه با handleSubscriptionEvent
    const { handleSubscriptionEvent } = await import('./application/handle-subscription-event.js');
    if (status === 'suspended') {
      await handleSubscriptionEvent(
        {
          subscriptionRepository: deps.subscriptionRepository,
          clock,
        },
        { subscriptionId: sub.id, event: 'PAYMENT_FAILED' },
      );
      await handleSubscriptionEvent(
        {
          subscriptionRepository: deps.subscriptionRepository,
          clock,
        },
        { subscriptionId: sub.id, event: 'PAYMENT_FAILED' },
      );
      await handleSubscriptionEvent(
        {
          subscriptionRepository: deps.subscriptionRepository,
          clock,
        },
        { subscriptionId: sub.id, event: 'GRACE_ENDED' },
      );
    } else if (status === 'canceled') {
      await handleSubscriptionEvent(
        {
          subscriptionRepository: deps.subscriptionRepository,
          clock,
        },
        { subscriptionId: sub.id, event: 'CANCEL_REQUESTED' },
      );
    }
    return deps.subscriptionRepository.findByOrganization('org-1');
  });
}

describe('entitlement domain', () => {
  it('hasFeature / getLimit برای پلن با feature/limit مشخص', () => {
    const plan = {
      id: 'plan-1',
      code: 'starter',
      name: 'Starter',
      priceRial: 100000,
      billingCycle: 'monthly' as const,
      trialDays: 14,
      isActive: true,
      features: ['maxUsers', 'maxLocations'],
      limits: { maxUsers: 5, maxLocations: 2 },
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    };
    expect(hasFeature(plan, 'maxUsers')).toBe(true);
    expect(getLimit(plan, 'maxUsers')).toBe(5);
    expect(hasFeature(plan, 'maxSkus')).toBe(false);
    expect(getLimit(plan, 'maxSkus')).toBeNull();
  });

  it('assertFeature: feature موجود pass، ناموجود FeatureNotEntitledError', () => {
    const plan = {
      id: 'plan-1',
      code: 'starter',
      name: 'Starter',
      priceRial: 100000,
      billingCycle: 'monthly' as const,
      trialDays: 14,
      isActive: true,
      features: ['maxUsers'],
      limits: { maxUsers: 5 },
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    };
    expect(() => assertFeature(plan, 'maxUsers')).not.toThrow();
    expect(() => assertFeature(plan, 'maxLocations')).toThrow(FeatureNotEntitledError);
  });

  it('assertWithinLimit: استفاده زیر limit pass، در/بالای limit LimitExceededError، limit نامحدود pass', () => {
    const plan = {
      id: 'plan-1',
      code: 'starter',
      name: 'Starter',
      priceRial: 100000,
      billingCycle: 'monthly' as const,
      trialDays: 14,
      isActive: true,
      features: ['maxUsers', 'unlimitedFeature'],
      limits: { maxUsers: 5 },
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    };
    expect(() => assertWithinLimit(plan, 'maxUsers', 4)).not.toThrow();
    expect(() => assertWithinLimit(plan, 'maxUsers', 5)).toThrow(LimitExceededError);
    expect(() => assertWithinLimit(plan, 'maxUsers', 6)).toThrow(LimitExceededError);
    expect(() => assertWithinLimit(plan, 'unlimitedFeature', 999999)).not.toThrow();
  });
});

describe('enforceFeature / enforceLimit', () => {
  it('با اشتراک فعال pass می‌کند', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    await createSubscription(deps, plan.id, 'active');

    await expect(
      enforceFeature(deps, 'org-1', 'maxUsers'),
    ).resolves.toBeUndefined();
    await expect(
      enforceLimit(deps, 'org-1', 'maxUsers', 1),
    ).resolves.toBeUndefined();
  });

  it('با اشتراک suspended SubscriptionInactiveError می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    await createSubscription(deps, plan.id, 'suspended');

    await expect(
      enforceFeature(deps, 'org-1', 'maxUsers'),
    ).rejects.toThrow(SubscriptionInactiveError);
    await expect(
      enforceLimit(deps, 'org-1', 'maxUsers', 1),
    ).rejects.toThrow(SubscriptionInactiveError);
  });

  it('با اشتراک canceled SubscriptionInactiveError می‌دهد', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    await createSubscription(deps, plan.id, 'canceled');

    await expect(
      enforceFeature(deps, 'org-1', 'maxUsers'),
    ).rejects.toThrow(SubscriptionInactiveError);
    await expect(
      enforceLimit(deps, 'org-1', 'maxUsers', 1),
    ).rejects.toThrow(SubscriptionInactiveError);
  });

  it('LimitExceededError وقتی استفاده از حد مجاز بیشتر است', async () => {
    const deps = makeDeps();
    const plan = await createPlan(deps);
    await createSubscription(deps, plan.id, 'active');

    await expect(
      enforceLimit(deps, 'org-1', 'maxUsers', 5),
    ).rejects.toThrow(LimitExceededError);
  });
});
