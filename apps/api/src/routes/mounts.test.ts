import { describe, expect, it, beforeAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import type { Env } from '../env.js';

/**
 * Regression: همه contextهای دارای presentation routes باید در اپ زنده سوار باشند.
 *
 * سابقه: ۸ کانتکست (identity/organizations/memberships/gold-ledger/
 * financial-accounting/inventory/network/notifications) route داشتند ولی در
 * registerRoutes سوار نبودند؛ تست‌های per-context سبز بودند ولی اپ زنده
 * endpointها را نداشت (SPEC: API_AND_SECURITY §1 route namespaces).
 */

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

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp({ env: testEnv });
  await app.ready();
});

const PROBES = [
  '/audit-events',
  '/outbox-messages',
  '/plans',
  '/catalog/families',
  '/parties',
  '/production-orders',
  '/rfqs',
  '/sales/shipments',
  '/pricing/lists',
  '/documents/templates',
  '/reports',
  '/discovery/sellers',
  '/admin/tenants',
  '/auth/matrix',
  '/api/v1/keifi/trade-templates',
  '/api/v1/import/mappings',
  '/api/v1/compliance/rulebooks/versions',
  '/ops/health',
  '/organizations/org-1/members',
  '/metal-accounts',
  '/accounts',
  '/warehouses',
  '/network/relationships',
  '/network/trade-references',
  '/pricing/observations/latest',
  '/notifications',
];

describe('mounted route namespaces (SPEC API §1)', () => {
  it('همه namespaceهای مورد انتظار سوار شده‌اند (404 نمی‌دهند)', async () => {
    for (const url of PROBES) {
      const response = await app.inject({ method: 'GET', url, headers: { 'x-organization-id': 'org-1' } });
      expect(response.statusCode, 'GET ' + url).not.toBe(404);
    }
  });

  it('gold ledger بدون tenant fail-closed است', async () => {
    const response = await app.inject({ method: 'GET', url: '/metal-accounts' });
    expect([400, 401]).toContain(response.statusCode);
  });

  it('identity با secrets واقعی سوار شده (OTP request)', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: '09123456789' },
    });
    expect(response.statusCode).toBe(200);
  });
});
