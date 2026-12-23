import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import type { Env } from './env.js';
import { InMemoryMembershipRepository } from './contexts/memberships/infrastructure/in-memory.repositories.js';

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
};

const OTHER_ORG = '99999999-9999-4999-8999-999999999999';

/** ورود کامل OTP → توکن دسترسی (مسیر واقعی auth). */
async function login(app: Awaited<ReturnType<typeof buildApp>>, phone: string): Promise<{ token: string; userId: string }> {
  const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone } });
  expect(req.statusCode).toBe(200);
  const code = req.json().devCode as string;
  const verify = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code } });
  expect(verify.statusCode).toBe(200);
  return { token: verify.json().accessToken as string, userId: verify.json().userId as string };
}

describe('JWT auth + RBAC end-to-end (buildApp)', () => {
  it('provisions a personal org with owner membership and authorizes it via JWT only', async () => {
    const memberships = new InMemoryMembershipRepository();
    const app = await buildApp({ env: testEnv, membershipRepository: memberships });
    await app.ready();
    const { token } = await login(app, '09121110001');

    // بدون توکن: 401 حتی اگر هدر کاربر جعلی باشد
    const noToken = await app.inject({ method: 'GET', url: '/me/memberships', headers: { 'x-user-id': 'spoofed' } });
    expect(noToken.statusCode).toBe(401);

    const mine = await app.inject({ method: 'GET', url: '/me/memberships', headers: { authorization: 'Bearer ' + token } });
    expect(mine.statusCode).toBe(200);
    const orgId = mine.json().data[0].organizationId as string;
    expect(orgId).toMatch(/^[0-9a-f-]{36}$/);
    expect(mine.json().data[0].role).toBe('owner');

    // عضو owner سازمان خودش: خواندن و نوشتن مجاز
    const read = await app.inject({
      method: 'GET',
      url: '/catalog/skus',
      headers: { authorization: 'Bearer ' + token, 'x-organization-id': orgId },
    });
    expect(read.statusCode).toBe(200);

    // سازمان دیگر: هدر x-organization-id به‌تنهایی اعتبار ندارد → 403
    const foreign = await app.inject({
      method: 'GET',
      url: '/catalog/skus',
      headers: { authorization: 'Bearer ' + token, 'x-organization-id': OTHER_ORG },
    });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json().error.code).toBe('FORBIDDEN');
    await app.close();
  });

  it('denies a viewer role on write operations with a machine-readable permission', async () => {
    const memberships = new InMemoryMembershipRepository();
    const app = await buildApp({ env: testEnv, membershipRepository: memberships });
    await app.ready();
    const { token, userId } = await login(app, '09121110002');
    const now = new Date();
    await memberships.create({
      id: 'm-viewer',
      organizationId: OTHER_ORG,
      userId,
      role: 'viewer',
      status: 'active',
      invitedBy: null,
      invitedAt: null,
      acceptedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const headers = { authorization: 'Bearer ' + token, 'x-organization-id': OTHER_ORG };
    const write = await app.inject({ method: 'POST', url: '/catalog/families', headers, payload: { code: 'F-1', name: 'خانواده' } });
    expect(write.statusCode).toBe(403);
    expect(write.json().error.details.permission).toBe('catalog:write');
    const read = await app.inject({ method: 'GET', url: '/catalog/families', headers });
    expect(read.statusCode).toBe(200);
    await app.close();
  });
});
