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
