import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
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

function buildApp(exposeDevCode: boolean): { app: ReturnType<typeof Fastify>; sms: FakeSmsProvider } {
  const app = Fastify({ logger: false });
  registerErrorHandler(app);
  const sms = new FakeSmsProvider();
  registerIdentityRoutes(app, {
    otpRepository: new InMemoryOtpRepository(),
    userRepository: new InMemoryUserRepository(),
    sessionRepository: new InMemorySessionRepository(),
    smsProvider: sms,
    clock: systemClock,
    idGenerator: uuidGenerator,
    otpSecret: OTP_SECRET,
    jwtSecret: JWT_SECRET,
    exposeDevCode,
  });
  return { app, sms };
}

describe('dev OTP code exposure', () => {
  it('returns devCode in dev mode and it matches the sent code', async () => {
    const { app, sms } = buildApp(true);
    await app.ready();
    const res = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone: PHONE } });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { devCode?: string };
    expect(body.devCode).toMatch(/^\d{6}$/);
    expect(body.devCode).toBe(sms.lastCode(PHONE));
  });

  it('omits devCode when exposure is disabled (production)', async () => {
    const { app } = buildApp(false);
    await app.ready();
    const res = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone: PHONE } });
    expect(res.statusCode).toBe(200);
    expect(res.json().devCode).toBeUndefined();
  });
});
