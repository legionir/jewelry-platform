/**
 * تست‌های دروازه اشتراک (subscription-gate) روی مسیرهای نوشتن سازمانی.
 */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { InMemorySubscriptionRepository } from '../contexts/billing/infrastructure/in-memory.repositories.js';
import type { Subscription } from '../contexts/billing/domain/subscription.js';
import type { Clock } from '../contexts/billing/application/ports.js';
import { registerSubscriptionGate } from './subscription-gate.js';

function fixedClock(start: string): Clock {
  const current = new Date(start).getTime();
  return { now: () => new Date(current) };
}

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

describe('subscription-gate plugin', () => {
  async function makeApp(subscriptionRepository: InMemorySubscriptionRepository, enabled = true) {
    const app = Fastify({ logger: false });
    app.decorateRequest('membership', null);
    app.addHook('preHandler', async (request) => {
      const org = request.headers['x-organization-id'];
      if (typeof org === 'string' && org !== '') {
        request.membership = { organizationId: org, userId: 'u1', role: 'owner' } as never;
      }
    });
    registerSubscriptionGate(app, {
      subscriptionRepository,
      clock: fixedClock('2026-06-15T00:00:00Z'),
      enabled,
    });
    app.setErrorHandler((error: { statusCode?: number; code?: string; message?: string }, _req, reply) => {
      reply.status(error.statusCode ?? 500).send({ error: { code: error.code, message: error.message } });
    });
    app.get('/catalog/families', async () => ({ ok: true }));
    app.post('/catalog/families', async () => ({ ok: true }));
    app.post('/invoices/:id/pay', async () => ({ ok: true }));
    app.post('/organizations/:id/subscription', async () => ({ ok: true }));
    return app;
  }

  it('سازمان بدون اشتراک: نوشتن 403، خواندن و مسیرهای billing آزاد', async () => {
    const repo = new InMemorySubscriptionRepository();
    const app = await makeApp(repo);
    const headers = { 'x-organization-id': 'org-1' };

    const write = await app.inject({ method: 'POST', url: '/catalog/families', headers });
    expect(write.statusCode).toBe(403);
    expect(write.json().error.code).toBe('SUBSCRIPTION_INACTIVE');

    expect((await app.inject({ method: 'GET', url: '/catalog/families', headers })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/invoices/inv-1/pay', headers })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/organizations/org-1/subscription', headers })).statusCode).toBe(200);
  });

  it('اشتراک active معتبر: نوشتن مجاز است', async () => {
    const repo = new InMemorySubscriptionRepository();
    await repo.create(baseSubscription());
    const app = await makeApp(repo);
    const res = await app.inject({
      method: 'POST',
      url: '/catalog/families',
      headers: { 'x-organization-id': 'org-1' },
    });
    expect(res.statusCode).toBe(200);
  });

  it('اشتراک منقضی‌شده: نوشتن مسدود است', async () => {
    const repo = new InMemorySubscriptionRepository();
    await repo.create(baseSubscription({ currentPeriodEnd: new Date('2026-06-01T00:00:00Z') }));
    const app = await makeApp(repo);
    const res = await app.inject({
      method: 'POST',
      url: '/catalog/families',
      headers: { 'x-organization-id': 'org-1' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('وقتی خاموش است هیچ چیزی مسدود نمی‌شود', async () => {
    const repo = new InMemorySubscriptionRepository();
    const app = await makeApp(repo, false);
    const res = await app.inject({
      method: 'POST',
      url: '/catalog/families',
      headers: { 'x-organization-id': 'org-1' },
    });
    expect(res.statusCode).toBe(200);
  });
});
