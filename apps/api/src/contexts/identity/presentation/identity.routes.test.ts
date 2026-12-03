/**
 * تست‌های routeهای identity با fastify.inject و وابستگی‌های in-memory.
 */

import { describe, expect, it, beforeAll } from 'vitest';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { registerIdentityRoutes } from './identity.routes.js';
import { registerErrorHandler } from '../../../plugins/error-handler.js';
import {
  InMemoryOtpRepository,
  InMemorySessionRepository,
  InMemoryUserRepository,
} from '../infrastructure/in-memory.repositories.js';
import { FakeSmsProvider } from '../infrastructure/sms-provider.js';
import { systemClock, uuidGenerator } from '../application/ports.js';

const OTP_SECRET = 'test-otp-pepper';
const JWT_SECRET = 'test-jwt-secret-that-is-long-enough!!';
const PHONE = '09121234567';

let app: FastifyInstance;
let sms: FakeSmsProvider;

beforeAll(async () => {
  app = Fastify({ logger: false });
  registerErrorHandler(app);

  sms = new FakeSmsProvider();
  registerIdentityRoutes(app, {
    otpRepository: new InMemoryOtpRepository(),
    userRepository: new InMemoryUserRepository(),
    sessionRepository: new InMemorySessionRepository(),
    smsProvider: sms,
    clock: systemClock,
    idGenerator: uuidGenerator,
    otpSecret: OTP_SECRET,
    jwtSecret: JWT_SECRET,
  });

  // بدون ready()، routeها ثبت نهایی نمی‌شوند و inject خطای 500 برمی‌گرداند.
  await app.ready();
  sms.clear();
});

describe('POST /auth/otp/request', () => {
  it('با شماره معتبر کد ارسال می‌کند', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: PHONE },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ phone: PHONE, expiresInSec: 300 });
    expect(sms.lastCode(PHONE)).toMatch(/^\d{6}$/);
  });

  it('با شماره نامعتبر 400 و کد INVALID_PHONE می‌دهد', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: '123' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('INVALID_PHONE');
  });

  it('ورودی بدشکل 400 و کد VALIDATION_ERROR می‌دهد', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: {},
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /auth/otp/verify', () => {
  it('با کد درست توکن‌ها را برمی‌گرداند', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: PHONE },
    });
    const code = sms.lastCode(PHONE);

    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone: PHONE, code },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.isNewUser).toBe(true);
    expect(body.accessToken.split('.').length).toBe(3);
    expect(typeof body.refreshToken).toBe('string');
  });

  it('با کد نادرست 400 و کد OTP_INVALID می‌دهد', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: PHONE },
    });

    const response = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone: PHONE, code: '000000' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('OTP_INVALID');
  });
});

describe('refresh / logout flow', () => {
  it('rotation توکن قدیمی را نامعتبر می‌کند', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: PHONE },
    });
    const code = sms.lastCode(PHONE);
    const verified = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone: PHONE, code },
    });
    const { refreshToken } = verified.json();

    const refreshed = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken },
    });
    expect(refreshed.statusCode).toBe(200);
    const newTokens = refreshed.json();
    expect(newTokens.refreshToken).not.toBe(refreshToken);

    // استفاده مجدد از توکن قدیمی → 401.
    const reuse = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('logout نشست را باطل می‌کند', async () => {
    const phone = '09121234570';
    await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone },
    });
    const code = sms.lastCode(phone);
    const verified = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone, code },
    });
    const { refreshToken } = verified.json();

    const out = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      payload: { refreshToken },
    });
    expect(out.statusCode).toBe(200);
    expect(out.json().revoked).toBe(true);

    const reuse = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
  });

  it('logout-all همه نشست‌ها را باطل می‌کند', async () => {
    const phone = '09121234569';
    await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone },
    });
    const code = sms.lastCode(phone);
    const verified = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone, code },
    });
    const { userId, refreshToken } = verified.json();

    const out = await app.inject({
      method: 'POST',
      url: '/auth/logout-all',
      payload: { userId },
    });
    expect(out.statusCode).toBe(200);
    expect(out.json().revokedCount).toBeGreaterThanOrEqual(1);

    const reuse = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
  });
});
