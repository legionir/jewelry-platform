import { describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  registerAccessControl,
  requiredPermissionFor,
  type RequestMembership,
} from './access-control.js';
import { InMemoryMembershipRepository } from '../contexts/memberships/infrastructure/in-memory.repositories.js';
import type { Membership } from '../contexts/memberships/domain/membership.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2026-01-01T00:00:00.000Z');

function membership(over: Partial<Membership> & { id: string; organizationId: string; userId: string; role: Membership['role'] }): Membership {
  return {
    status: 'active',
    invitedBy: null,
    invitedAt: null,
    acceptedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

async function buildApp(repo: InMemoryMembershipRepository): Promise<FastifyInstance> {
  const app = Fastify();
  // شبیه‌سازی auth-guard: هویت از هدر تستی x-test-user (فقط در این تست).
  app.addHook('preHandler', async (request) => {
    const h = request.headers['x-test-user'];
    (request as unknown as { user: { id: string } | null }).user =
      typeof h === 'string' && h.length > 0 ? { id: h } : null;
    request.membership = null;
  });
  registerAccessControl(app, { membershipRepository: repo });
  app.get('/catalog/skus', async (request) => ({ membership: request.membership }));
  app.post('/catalog/skus', async () => ({ ok: true }));
  app.get('/reports/exports', async () => ({ data: [] }));
  app.delete('/organizations/:id/members/:userId', async () => ({ ok: true }));
  app.post('/organizations/:id/invitations', async () => ({ ok: true }));
  app.get('/catalog/public', async () => ({ data: [] }));
  app.get('/me/memberships', async () => ({ data: [] }));
  await app.ready();
  return app;
}

describe('requiredPermissionFor', () => {
  it('maps read/write domains to the right permissions', () => {
    expect(requiredPermissionFor('GET', '/catalog/skus')).toBe('catalog:read');
    expect(requiredPermissionFor('POST', '/catalog/skus')).toBe('catalog:write');
    expect(requiredPermissionFor('GET', '/reports/exports')).toBe('report:read');
    expect(requiredPermissionFor('POST', '/reports/exports')).toBe('report:write');
    expect(requiredPermissionFor('GET', '/metal-accounts')).toBe('ledger:read');
    expect(requiredPermissionFor('GET', '/warehouses')).toBe('warehouse:read');
    expect(requiredPermissionFor('GET', '/discovery/moderation/queue')).toBe('discovery:moderate');
    expect(requiredPermissionFor('GET', '/me/memberships')).toBe('org:read');
  });

  it('maps organization member operations to member permissions', () => {
    expect(requiredPermissionFor('DELETE', '/organizations/o/members/u')).toBe('member:remove');
    expect(requiredPermissionFor('GET', '/organizations/o/members')).toBe('member:read');
    expect(requiredPermissionFor('POST', '/organizations/o/invitations')).toBe('member:invite');
    expect(requiredPermissionFor('GET', '/organizations/o/invitations')).toBe('member:read');
  });
});

describe('registerAccessControl', () => {
  it('rejects a valid token whose user is not a member of the organization', async () => {
    const repo = new InMemoryMembershipRepository();
    const app = await buildApp(repo);
    const res = await app.inject({ method: 'GET', url: '/catalog/skus', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('rejects suspended memberships', async () => {
    const repo = new InMemoryMembershipRepository();
    await repo.create(membership({ id: 'm1', organizationId: ORG_A, userId: 'u1', role: 'owner', status: 'suspended' }));
    const app = await buildApp(repo);
    const res = await app.inject({ method: 'GET', url: '/catalog/skus', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } });
    expect(res.statusCode).toBe(403);
  });

  it('allows an active viewer to read but denies writes', async () => {
    const repo = new InMemoryMembershipRepository();
    await repo.create(membership({ id: 'm1', organizationId: ORG_A, userId: 'u1', role: 'viewer' }));
    const app = await buildApp(repo);
    const read = await app.inject({ method: 'GET', url: '/catalog/skus', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } });
    expect(read.statusCode).toBe(200);
    expect((read.json().membership as RequestMembership).role).toBe('viewer');
    const write = await app.inject({ method: 'POST', url: '/catalog/skus', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } });
    expect(write.statusCode).toBe(403);
    expect(write.json().error.details.permission).toBe('catalog:write');
  });

  it('allows an owner to write and to remove members in their own organization only', async () => {
    const repo = new InMemoryMembershipRepository();
    await repo.create(membership({ id: 'm1', organizationId: ORG_A, userId: 'u1', role: 'owner' }));
    const app = await buildApp(repo);
    expect((await app.inject({ method: 'POST', url: '/catalog/skus', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: '/organizations/' + ORG_A + '/members/u2', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } })).statusCode).toBe(200);
    // همان کاربر در سازمان دیگر عضو نیست
    expect((await app.inject({ method: 'DELETE', url: '/organizations/' + ORG_B + '/members/u2', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_B } })).statusCode).toBe(403);
  });

  it('denies a manager removing members (owner/admin only)', async () => {
    const repo = new InMemoryMembershipRepository();
    await repo.create(membership({ id: 'm1', organizationId: ORG_A, userId: 'u1', role: 'manager' }));
    const app = await buildApp(repo);
    const res = await app.inject({ method: 'DELETE', url: '/organizations/' + ORG_A + '/members/u2', headers: { 'x-test-user': 'u1', 'x-organization-id': ORG_A } });
    expect(res.statusCode).toBe(403);
  });

  it('leaves public and exempt routes untouched, and does not require org header on non-tenant routes', async () => {
    const repo = new InMemoryMembershipRepository();
    const app = await buildApp(repo);
    expect((await app.inject({ method: 'GET', url: '/catalog/public', headers: { 'x-organization-id': ORG_A } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/me/memberships', headers: { 'x-organization-id': ORG_A } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/catalog/skus', headers: { 'x-test-user': 'u1' } })).statusCode).toBe(200);
  });

  it('fails closed with 400 for a non-UUID organization header', async () => {
    const repo = new InMemoryMembershipRepository();
    const app = await buildApp(repo);
    const res = await app.inject({ method: 'GET', url: '/catalog/skus', headers: { 'x-test-user': 'u1', 'x-organization-id': 'org-1' } });
    expect(res.statusCode).toBe(400);
  });
});
