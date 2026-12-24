import { describe, expect, it, beforeAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import type { Env } from './env.js';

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

describe('GET /healthz', () => {
  it('returns 200 with correct shape', async () => {
    const response = await app.inject({ method: 'GET', url: '/healthz' });

    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body).toMatchObject({
      status: 'ok',
      service: 'jip-api',
      version: '0.1.0',
    });
    expect(typeof body.uptimeSeconds).toBe('number');
    expect(typeof body.timestamp).toBe('string');
  });
});

describe('GET /readyz', () => {
  it('returns 503 when dependencies are not registered', async () => {
    const response = await app.inject({ method: 'GET', url: '/readyz' });

    expect(response.statusCode).toBe(503);

    const body = response.json();
    expect(body.status).toBe('down');
    expect(body.checks.db.status).toBe('down');
    expect(body.checks.redis.status).toBe('down');
    expect(body.checks.s3.status).toBe('down');
  });
});

describe('tenant context header validation', () => {
  it('answers 400 (not 500) for an invalid x-organization-id', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { 'x-organization-id': 'not-a-uuid' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('INVALID_ORGANIZATION_ID');
  });
});

describe('production hardening (item 0.2)', () => {
  const productionEnv = (overrides: Partial<Env> = {}): Env => ({
    ...testEnv,
    NODE_ENV: 'production',
    PLATFORM_ADMIN_KEY: 'ci-admin-key-0123456789',
    DOCUMENT_SIGNING_SECRET: 'ci-document-signing-secret-0123456789ab',
    SWAGGER_ENABLED: undefined,
    ...overrides,
  });

  it('hides /docs in production by default and enables it only with SWAGGER_ENABLED=true', async () => {
    const prod = await buildApp({ env: productionEnv() });
    try {
      const hidden = await prod.inject({ method: 'GET', url: '/docs' });
      expect(hidden.statusCode).toBe(404);
    } finally {
      await prod.close();
    }

    const prodWithDocs = await buildApp({ env: productionEnv({ SWAGGER_ENABLED: true }) });
    try {
      const shown = await prodWithDocs.inject({ method: 'GET', url: '/docs' });
      expect(shown.statusCode).toBe(200);
    } finally {
      await prodWithDocs.close();
    }
  });

  it('uses X-Forwarded-For only when TRUST_PROXY=true', async () => {
    const behindProxy = await buildApp({ env: { ...testEnv, TRUST_PROXY: 'true', RATE_LIMIT_MAX: 1 } });
    try {
      const first = await behindProxy.inject({
        method: 'GET', url: '/healthz', remoteAddress: '10.0.0.1', headers: { 'x-forwarded-for': '203.0.113.1' },
      });
      const second = await behindProxy.inject({
        method: 'GET', url: '/healthz', remoteAddress: '10.0.0.1', headers: { 'x-forwarded-for': '203.0.113.2' },
      });
      expect(first.statusCode).toBe(200);
      expect(second.statusCode).toBe(200);
    } finally {
      await behindProxy.close();
    }

    const direct = await buildApp({ env: { ...testEnv, TRUST_PROXY: undefined, RATE_LIMIT_MAX: 1 } });
    try {
      const first = await direct.inject({
        method: 'GET', url: '/healthz', remoteAddress: '10.0.0.1', headers: { 'x-forwarded-for': '203.0.113.1' },
      });
      const second = await direct.inject({
        method: 'GET', url: '/healthz', remoteAddress: '10.0.0.1', headers: { 'x-forwarded-for': '203.0.113.2' },
      });
      expect(first.statusCode).toBe(200);
      expect(second.statusCode).toBe(429);
    } finally {
      await direct.close();
    }
  });

  it('accepts a typed pino logger without casts and emits structured JSON logs', async () => {
    const pino = (await import('pino')).default;
    const lines: string[] = [];
    const destination = {
      write(chunk: string) {
        lines.push(chunk);
      },
    };
    const logger = pino({ level: 'info' }, destination);
    const logged = await buildApp({ env: testEnv, logger });
    try {
      const response = await logged.inject({ method: 'GET', url: '/healthz' });
      expect(response.statusCode).toBe(200);
      expect(lines.length).toBeGreaterThan(0);
      const parsed = JSON.parse(lines[0] ?? '{}') as { requestId?: unknown; req?: { url?: string } };
      expect(typeof parsed.requestId).toBe('string');
      expect(parsed.req?.url).toBe('/healthz');
    } finally {
      await logged.close();
    }
  });
});
