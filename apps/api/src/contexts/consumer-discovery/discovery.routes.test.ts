/** Consumer-discovery routes tests. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerDiscoveryRoutes } from './presentation/discovery.routes.js';
import { InMemoryFavoriteRepository, InMemoryInquiryRepository, InMemoryModerationRepository, InMemorySellerProfileRepository } from './infrastructure/in-memory.repositories.js';

function buildApp() {
  const app = Fastify();
  let n = 0;
  registerDiscoveryRoutes(app, {
    sellers: new InMemorySellerProfileRepository(),
    inquiries: new InMemoryInquiryRepository(),
    favorites: new InMemoryFavoriteRepository(),
    moderation: new InMemoryModerationRepository(),
    clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
    idGenerator: { generate: () => 'r-' + (++n) },
  });
  return app;
}

describe('discovery routes', () => {
  it('publishes profile and searches publicly', async () => {
    const app = buildApp();
    const put = await app.inject({
      method: 'PUT', url: '/discovery/seller/profile',
      headers: { 'x-organization-id': 's1' },
      payload: { displayName: 'گالری تهران', city: 'تهران', capabilities: ['سکه'] },
    });
    expect(put.statusCode).toBe(200);
    const search = await app.inject({ method: 'GET', url: '/discovery/sellers?city=تهران' });
    expect(search.json().total).toBe(1);
    const one = await app.inject({ method: 'GET', url: '/discovery/sellers/s1' });
    expect(one.statusCode).toBe(200);
    const missing = await app.inject({ method: 'GET', url: '/discovery/sellers/ghost' });
    expect(missing.statusCode).toBe(404);
  });

  it('runs inquiry lifecycle with sla flag', async () => {
    const app = buildApp();
    await app.inject({
      method: 'PUT', url: '/discovery/seller/profile',
      headers: { 'x-organization-id': 's1' },
      payload: { displayName: 'گالری', city: 'تهران' },
    });
    const denied = await app.inject({
      method: 'POST', url: '/discovery/inquiries',
      payload: { sellerOrganizationId: 's1', message: 'سلام', contact: '0912', consentGiven: false },
    });
    expect(denied.statusCode).toBe(422);
    const created = await app.inject({
      method: 'POST', url: '/discovery/inquiries',
      headers: { 'x-consumer-key': 'user-abc' },
      payload: { sellerOrganizationId: 's1', message: 'قیمت؟', contact: '09120000000', consentGiven: true },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id;
    const ans = await app.inject({
      method: 'POST', url: '/discovery/inquiries/' + id + '/answer',
      headers: { 'x-organization-id': 's1' },
      payload: { message: 'پاسخ فروشنده' },
    });
    expect(ans.json().withinSla).toBe(true);
    const other = await app.inject({
      method: 'POST', url: '/discovery/inquiries/' + id + '/answer',
      headers: { 'x-organization-id': 's2' },
      payload: { message: 'x' },
    });
    expect(other.statusCode).toBe(404);
  });

  it('isolates favorites by consumer key', async () => {
    const app = buildApp();
    const noKey = await app.inject({
      method: 'POST', url: '/discovery/favorites',
      payload: { kind: 'seller', refId: 's1' },
    });
    expect(noKey.statusCode).toBe(400);
    const add = await app.inject({
      method: 'POST', url: '/discovery/favorites',
      headers: { 'x-consumer-key': 'user-1' },
      payload: { kind: 'seller', refId: 's1' },
    });
    expect(add.statusCode).toBe(201);
    const dup = await app.inject({
      method: 'POST', url: '/discovery/favorites',
      headers: { 'x-consumer-key': 'user-1' },
      payload: { kind: 'seller', refId: 's1' },
    });
    expect(dup.statusCode).toBe(409);
    const mine = await app.inject({ method: 'GET', url: '/discovery/favorites', headers: { 'x-consumer-key': 'user-1' } });
    expect(mine.json().total).toBe(1);
    const yours = await app.inject({ method: 'GET', url: '/discovery/favorites', headers: { 'x-consumer-key': 'user-2' } });
    expect(yours.json().total).toBe(0);
    const del = await app.inject({ method: 'DELETE', url: '/discovery/favorites?kind=seller&refId=s1', headers: { 'x-consumer-key': 'user-1' } });
    expect(del.statusCode).toBe(200);
  });

  it('handles moderation submit-list-review', async () => {
    const app = buildApp();
    const sub = await app.inject({
      method: 'POST', url: '/discovery/moderation',
      payload: { targetType: 'seller', targetOrgId: 's1', targetId: 's1', reason: 'توضیح کافی برای بررسی این گزارش' },
    });
    expect(sub.statusCode).toBe(201);
    const id = sub.json().data.id;
    const list = await app.inject({ method: 'GET', url: '/discovery/moderation', headers: { 'x-organization-id': 's1' } });
    expect(list.json().total).toBe(1);
    const rev = await app.inject({
      method: 'POST', url: '/discovery/moderation/' + id + '/review',
      headers: { 'x-organization-id': 's1' },
      payload: { action: 'action' },
    });
    expect(rev.json().data.status).toBe('actioned');
  });
});
