import { describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import type { Env } from './env.js';
import { isPublicPath } from './plugins/auth-guard.js';
import { InMemoryMembershipRepository } from './contexts/memberships/infrastructure/in-memory.repositories.js';
import { AUTHORIZATION_ROLES, hasAuthorization, AuthorizationPermission } from './contexts/authorization/domain/permissions.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgres://user:pass@localhost:5432/jip',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY: 'minioadmin',
  S3_SECRET_KEY: 'minioadmin',
  S3_BUCKET: 'jip-dev',
  S3_FORCE_PATH_STYLE: true,
  JWT_SECRET: 'test-secret-that-is-at-least-32-chars-long!!',
  OTP_SECRET: 'test-otp-secret-that-is-at-least-32-chars!!',
  CORS_ORIGINS: ['http://localhost:4200'],
  RATE_LIMIT_MAX: 10000,
};

const TEST_UUID = '11111111-1111-4111-8111-111111111111';
const TEST_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

interface RegisteredRoute {
  method: string;
  path: string;
}

function routesFromTree(tree: string): RegisteredRoute[] {
  const stack: string[] = [];
  const routes: RegisteredRoute[] = [];
  for (const raw of tree.split('\n')) {
    const line = raw.replace(/\u001b\[[0-9;]*m/g, '');
    const match = line.match(/^((?:│   |    )*)(?:├── |└── )(.*)$/);
    if (match === null) continue;
    const depth = (match[1] ?? '').length / 4;
    let content = (match[2] ?? '').trim();
    let methods: string[] = [];
    const methodMatch = content.match(/^(.*?) \(([A-Z, ]+)\)$/);
    if (methodMatch !== null) {
      content = (methodMatch[1] ?? '').trim();
      methods = (methodMatch[2] ?? '').split(',').map((s) => s.trim());
    }
    stack.length = depth;
    stack[depth] = content;
    if (methods.length === 0) continue;
    let path = stack.slice(0, depth + 1).join('/').replace(/\/+/g, '/');
    if (!path.startsWith('/')) path = '/' + path;
    path = path.replace(/:(\w+)(\|:\w+)*/g, TEST_UUID);
    for (const method of methods) {
      if (TEST_METHODS.has(method) && path.includes('*') === false) {
        routes.push({ method, path });
      }
    }
  }
  return routes;
}

async function login(
  app: FastifyInstance,
  phone: string,
  remoteAddress = '10.20.0.1',
): Promise<{ token: string; userId: string }> {
  const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone }, remoteAddress });
  expect(req.statusCode).toBe(200);
  const verify = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code: req.json().devCode }, remoteAddress });
  expect(verify.statusCode).toBe(200);
  return { token: verify.json().accessToken as string, userId: verify.json().userId as string };
}

describe('route coverage: every registered route is protected unless explicitly public or platform-key (item 0.5)', () => {
  it('rejects unauthenticated requests on every non-public, non-platform route', async () => {
    const app = await buildApp({ env: testEnv });
    await app.ready();
    try {
      const routes = routesFromTree(app.printRoutes({ commonPrefix: false }));
      expect(routes.length).toBeGreaterThan(100);
      const protectedRoutes = routes.filter(
        (r) => r.path !== '/' && isPublicPath(r.path) === false && r.path.startsWith('/admin') === false,
      );
      expect(protectedRoutes.length).toBeGreaterThan(80);
      const failures: string[] = [];
      for (const route of protectedRoutes) {
        const response = await app.inject({
          method: route.method as 'GET',
          url: route.path,
          headers: {
            'x-user-id': '00000000-0000-4000-8000-000000000001',
            'x-organization-id': TEST_UUID,
            'x-platform-key': 'forged-platform-key',
          },
          ...(route.method === 'GET' || route.method === 'DELETE' ? {} : { payload: {} }),
        });
        if (response.statusCode === 401) {
          if (response.json().error?.code !== 'UNAUTHENTICATED') failures.push(`${route.method} ${route.path}: 401 ${response.body}`);
          continue;
        }
        // Fastify validates request schemas before preHandler hooks; a schema rejection (400)
        // is acceptable here because the request still never reaches a handler. 2xx/5xx is not.
        if (response.statusCode !== 400) {
          failures.push(`${route.method} ${route.path}: ${response.statusCode} ${response.body.slice(0, 120)}`);
        }
      }
      expect(failures).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it('rejects platform-admin routes without a valid x-platform-key', async () => {
    const app = await buildApp({ env: testEnv });
    await app.ready();
    try {
      const routes = routesFromTree(app.printRoutes({ commonPrefix: false })).filter((r) => r.path.startsWith('/admin'));
      expect(routes.length).toBeGreaterThan(5);
      const failures: string[] = [];
      for (const route of routes) {
        const response = await app.inject({
          method: route.method as 'GET',
          url: route.path,
          headers: { 'x-platform-key': 'wrong-key' },
          ...(route.method === 'GET' || route.method === 'DELETE' ? {} : { payload: {} }),
        });
        if (response.statusCode < 400 || response.statusCode === 404 || response.statusCode >= 500) {
          failures.push(`${route.method} ${route.path}: ${response.statusCode}`);
        }
      }
      expect(failures).toEqual([]);
    } finally {
      await app.close();
    }
  });
});

describe('RBAC: every role is exercised against allowed and denied actions (item 0.5)', () => {
  it('enforces the permission matrix for all six roles', async () => {
    const memberships = new InMemoryMembershipRepository();
    const app = await buildApp({ env: testEnv, membershipRepository: memberships });
    await app.ready();
    try {
      const writePermissions = [
        AuthorizationPermission.CatalogWrite,
        AuthorizationPermission.OrderWrite,
        AuthorizationPermission.LedgerWrite,
        AuthorizationPermission.WarehouseWrite,
        AuthorizationPermission.DocumentWrite,
        AuthorizationPermission.ReportWrite,
        AuthorizationPermission.DiscoveryWrite,
      ] as const;
      for (const permission of writePermissions) {
        expect(hasAuthorization('viewer', permission)).toBe(false);
      }
      for (const role of AUTHORIZATION_ROLES) {
        const { token, userId } = await login(
          app,
          `0912200${String(AUTHORIZATION_ROLES.indexOf(role)).padStart(4, '0')}`,
          `10.20.0.${String(AUTHORIZATION_ROLES.indexOf(role) + 1)}`,
        );
        const now = new Date();
        await memberships.create({
          id: `m-${role}`,
          organizationId: TEST_UUID,
          userId,
          role,
          status: 'active',
          invitedBy: null,
          invitedAt: null,
          acceptedAt: now,
          createdAt: now,
          updatedAt: now,
        });
        const headers = { authorization: 'Bearer ' + token, 'x-organization-id': TEST_UUID };
        const read = await app.inject({ method: 'GET', url: '/catalog/families', headers });
        if (hasAuthorization(role, AuthorizationPermission.CatalogRead)) {
          expect(read.statusCode).toBe(200);
        } else {
          expect(read.statusCode).toBe(403);
          expect(read.json().error.details.permission).toBe('catalog:read');
        }

        const write = await app.inject({
          method: 'POST',
          url: '/catalog/families',
          headers,
          payload: { code: `F-${role}`, name: `خانواده ${role}` },
        });
        if (hasAuthorization(role, AuthorizationPermission.CatalogWrite)) {
          expect(write.statusCode).toBeLessThan(300);
        } else {
          expect(write.statusCode).toBe(403);
          expect(write.json().error.details.permission).toBe('catalog:write');
        }
      }
    } finally {
      await app.close();
    }
  });
});

describe('platform-admin key boundary and tenant support-ticket auth (item 0.5)', () => {
  it('accepts a valid platform key without a JWT but rejects missing/invalid keys', async () => {
    const key = 'test-platform-key-0123456789';
    const app = await buildApp({ env: { ...testEnv, PLATFORM_ADMIN_KEY: key } });
    await app.ready();
    try {
      const ok = await app.inject({
        method: 'GET', url: '/admin/tenants?status=active',
        headers: { 'x-organization-id': TEST_UUID, 'x-platform-key': key },
      });
      expect(ok.statusCode).toBe(200);
      const missing = await app.inject({ method: 'GET', url: '/admin/tenants', headers: { 'x-organization-id': TEST_UUID } });
      expect(missing.statusCode).toBe(401);
      const wrong = await app.inject({
        method: 'GET', url: '/admin/tenants',
        headers: { 'x-organization-id': TEST_UUID, 'x-platform-key': 'wrong-key' },
      });
      expect(wrong.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('requires JWT plus active org membership for tenant support tickets', async () => {
    const memberships = new InMemoryMembershipRepository();
    const app = await buildApp({ env: testEnv, membershipRepository: memberships });
    await app.ready();
    try {
      const { token, userId } = await login(app, '09123000001');
      const now = new Date();
      await memberships.create({
        id: 'm-support-owner', organizationId: TEST_UUID, userId, role: 'owner', status: 'active',
        invitedBy: null, invitedAt: null, acceptedAt: now, createdAt: now, updatedAt: now,
      });
      const payload = { subject: 'مشکل ورود به سامانه', message: 'از دیروز نمی‌توانم وارد شوم لطفا بررسی کنید' };
      const anonymous = await app.inject({
        method: 'POST', url: '/admin/support/tickets',
        headers: { 'x-organization-id': TEST_UUID }, payload,
      });
      expect(anonymous.statusCode).toBe(401);

      const headers = { authorization: 'Bearer ' + token, 'x-organization-id': TEST_UUID };
      const created = await app.inject({ method: 'POST', url: '/admin/support/tickets', headers, payload });
      expect(created.statusCode).toBe(201);
      const list = await app.inject({ method: 'GET', url: '/admin/support/tickets', headers });
      expect(list.statusCode).toBe(200);
      expect(list.json().total).toBe(1);

      const foreign = await app.inject({
        method: 'GET', url: '/admin/support/tickets',
        headers: { authorization: 'Bearer ' + token, 'x-organization-id': '22222222-2222-4222-8222-222222222222' },
      });
      expect(foreign.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });
});
