/**
 * تست: ایجاد سازمان جدید به‌صورت خودکار trial اشتراک پلتفرم را شروع می‌کند.
 */

import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerOrganizationSuite } from './organization-suite-routes.js';
import { InMemoryOrganizationRepository } from '../contexts/organizations/infrastructure/in-memory.repositories.js';
import { InMemoryMembershipRepository } from '../contexts/memberships/infrastructure/in-memory.repositories.js';
import {
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from '../contexts/billing/infrastructure/in-memory.repositories.js';
import { createPlanUseCase } from '../contexts/billing/application/create-plan.js';
import { systemClock, uuidGenerator } from '../contexts/billing/application/ports.js';

describe('auto trial on organization creation', () => {
  it('اولین پلن فعال (ترجیحاً starter) را با وضعیت trial ایجاد می‌کند', async () => {
    const app = Fastify();
    const planRepository = new InMemoryPlanRepository();
    const subscriptionRepository = new InMemorySubscriptionRepository();
    await createPlanUseCase(
      { planRepository, idGenerator: uuidGenerator, clock: systemClock },
      { code: 'pro', name: 'حرفه‌ای', priceRial: 5_000_000, billingCycle: 'monthly', trialDays: 14 },
    );
    await createPlanUseCase(
      { planRepository, idGenerator: uuidGenerator, clock: systemClock },
      { code: 'starter', name: 'پایه', priceRial: 2_000_000, billingCycle: 'monthly', trialDays: 14 },
    );
    registerOrganizationSuite(app, {
      organizationRepository: new InMemoryOrganizationRepository(),
      membershipRepository: new InMemoryMembershipRepository(),
      billing: { planRepository, subscriptionRepository },
    });
    await app.ready();
    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      payload: { name: 'گالری آزمون', type: 'retailer' },
    });
    expect(response.statusCode).toBe(201);
    const organizationId = response.json().id as string;
    const subscription = await subscriptionRepository.findByOrganization(organizationId);
    expect(subscription).not.toBeNull();
    expect(subscription?.status).toBe('trial');
    const starter = await planRepository.findByCode('starter');
    expect(subscription?.planId).toBe(starter?.id);
    expect(subscription?.trialEndsAt).not.toBeNull();
    await app.close();
  });
});
