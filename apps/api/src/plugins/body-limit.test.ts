import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import type { Env } from '../env.js';

const baseEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  LOG_LEVEL: 'error',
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

function bigJson(bytes: number): string {
  const head = '{"phone":"09121234567","pad":"';
  const tail = '"}';
  return head + 'x'.repeat(Math.max(0, bytes - head.length - tail.length)) + tail;
}

describe('سقف اندازهٔ بدنهٔ درخواست (bodyLimit) — پیش‌فرض ۱ مگابایت', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ env: baseEnv });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('بدنهٔ ۱.۱ مگابایتی را با ۴۱۳ و کد استاندارد رد می‌کند', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      headers: { 'content-type': 'application/json' },
      payload: bigJson(1_100_000),
    });

    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe('FST_ERR_CTP_BODY_TOO_LARGE');
  });

  it('بدنهٔ کوچک معتبر را ۴۱۳ نمی‌کند', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ phone: '09121234567' }),
    });

    expect(response.statusCode).not.toBe(413);
    expect(response.statusCode).toBe(200);
  });
});

describe('سقف اندازهٔ بدنهٔ درخواست — قابل تنظیم با BODY_LIMIT_BYTES', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ env: { ...baseEnv, BODY_LIMIT_BYTES: 2048 } });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('با سقف ۲ کیلوبایت، بدنهٔ ۴ کیلوبایتی ۴۱۳ می‌گیرد', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      headers: { 'content-type': 'application/json' },
      payload: bigJson(4096),
    });

    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe('FST_ERR_CTP_BODY_TOO_LARGE');
  });
});
