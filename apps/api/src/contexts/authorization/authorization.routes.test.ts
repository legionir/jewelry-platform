/** Authorization routes tests. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerAuthorizationRoutes } from './presentation/authorization.routes.js';
import { InMemoryApprovalRepository } from './infrastructure/in-memory.repositories.js';
import type { AuthorizationRole } from './domain/permissions.js';

/**
 * نقش‌های عضویت در تست: کلید `${orgId}:${userId}` → نقش.
 * نقش دیگر از هدر x-role خوانده نمی‌شود؛ از همین نقشه (شبیه‌ساز عضویت) می‌آید.
 */
const ROLES: Record<string, AuthorizationRole> = {
  'o1:u-manager': 'manager',
  'o1:u-admin': 'admin',
  'o2:u-owner': 'owner',
};

function buildApp() {
  const app = Fastify();
  let n = 0;
  // شبیه‌ساز auth guard: کاربر احرازشده را از هدر تستی x-test-user می‌گذارد.
  app.addHook('preHandler', async (request) => {
    const raw = request.headers['x-test-user'];
    request.user = typeof raw === 'string' && raw.length > 0 ? { id: raw, phone: '09120000000' } : null;
  });
  registerAuthorizationRoutes(app, {
    approvals: new InMemoryApprovalRepository(),
    roleResolver: async ({ organizationId, userId }) => ROLES[organizationId + ':' + userId] ?? null,
    clock: { now: () => new Date('2026-03-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'r-' + (++n) },
  });
  return app;
}

function org(userId: string, orgId: string): Record<string, string> {
  return { 'x-organization-id': orgId, 'x-test-user': userId };
}

describe('authorization routes', () => {
  it('serves permissions and the full matrix', async () => {
    const app = buildApp();
    const perms = await app.inject({ method: 'GET', url: '/auth/permissions?role=viewer' });
    expect(perms.statusCode).toBe(200);
    const list = perms.json().data as string[];
    expect(list.indexOf('org:read') >= 0).toBe(true);
    expect(list.indexOf('platform:tenant_write') >= 0).toBe(false);
    const bad = await app.inject({ method: 'GET', url: '/auth/permissions?role=ghost' });
    expect(bad.statusCode).toBe(400);
    const matrix = await app.inject({ method: 'GET', url: '/auth/matrix' });
    expect(matrix.statusCode).toBe(200);
    expect(Object.keys(matrix.json().data)).toHaveLength(6);
  });

  it('runs a two-person approval flow over HTTP', async () => {
    const app = buildApp();
    const created = await app.inject({
      method: 'POST',
      url: '/auth/approvals',
      headers: org('u-manager', 'o1'),
      payload: { action: 'tenant:suspend', payload: { tenant: 'o9' }, requestedBy: 'u-manager' },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;
    const self = await app.inject({
      method: 'POST',
      url: '/auth/approvals/' + id + '/decide',
      headers: org('u-admin', 'o1'),
      payload: { decidedBy: 'u-manager', decision: 'approve' },
    });
    expect(self.statusCode).toBe(403);
    const weak = await app.inject({
      method: 'POST',
      url: '/auth/approvals/' + id + '/decide',
      headers: org('u-manager', 'o1'),
      payload: { decidedBy: 'u-other', decision: 'approve' },
    });
    expect(weak.statusCode).toBe(403);
    const ok = await app.inject({
      method: 'POST',
      url: '/auth/approvals/' + id + '/decide',
      headers: org('u-admin', 'o1'),
      payload: { decidedBy: 'u-admin', decision: 'approve', reason: 'verified' },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().data.status).toBe('approved');
    const list = await app.inject({
      method: 'GET',
      url: '/auth/approvals?status=approved',
      headers: { 'x-organization-id': 'o1' },
    });
    expect(list.json().total).toBe(1);
  });

  it('rejects unknown actions, bad roles and foreign tenants', async () => {
    const app = buildApp();
    const unknown = await app.inject({
      method: 'POST',
      url: '/auth/approvals',
      headers: org('u-admin', 'o1'),
      payload: { action: 'catalog:write', requestedBy: 'u-admin' },
    });
    expect(unknown.statusCode).toBe(422);
    // کاربر بدون عضویت در سازمان → 403 (نقش دیگر از هدر نمی‌آید).
    const noRole = await app.inject({
      method: 'POST',
      url: '/auth/approvals',
      headers: { 'x-organization-id': 'o1', 'x-test-user': 'u-ghost' },
      payload: { action: 'tenant:suspend', requestedBy: 'u-admin' },
    });
    expect(noRole.statusCode).toBe(403);
    const created = await app.inject({
      method: 'POST',
      url: '/auth/approvals',
      headers: org('u-admin', 'o1'),
      payload: { action: 'outbox:replay', requestedBy: 'u-admin' },
    });
    const id = created.json().data.id as string;
    const foreign = await app.inject({
      method: 'POST',
      url: '/auth/approvals/' + id + '/decide',
      headers: org('u-owner', 'o2'),
      payload: { decidedBy: 'u-owner', decision: 'approve' },
    });
    expect(foreign.statusCode).toBe(404);
    const missing = await app.inject({
      method: 'GET',
      url: '/auth/approvals',
      headers: { 'x-organization-id': '' },
    });
    expect(missing.statusCode).toBe(400);
  });

  it('ignores the x-role header entirely', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/auth/approvals',
      headers: { 'x-organization-id': 'o1', 'x-test-user': 'u-ghost', 'x-role': 'owner' },
      payload: { action: 'tenant:suspend', requestedBy: 'u-ghost' },
    });
    expect(res.statusCode).toBe(403);
  });
});
