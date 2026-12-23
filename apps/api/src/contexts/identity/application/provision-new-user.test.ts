import { describe, expect, it } from 'vitest';
import { verifyOtp } from './verify-otp.js';
import { requestOtp } from './request-otp.js';
import {
  InMemoryOtpRepository,
  InMemorySessionRepository,
  InMemoryUserRepository,
} from '../infrastructure/in-memory.repositories.js';
import { FakeSmsProvider } from '../infrastructure/sms-provider.js';
import { systemClock, uuidGenerator } from './ports.js';

const OTP_SECRET = 'test-otp-pepper';
const JWT_SECRET = 'test-jwt-secret-that-is-long-enough!!';
const PHONE = '09121234567';

describe('verifyOtp provisioning hook', () => {
  it('calls provisionNewUser for a user with no memberships', async () => {
    const otpRepository = new InMemoryOtpRepository();
    const userRepository = new InMemoryUserRepository();
    const sessionRepository = new InMemorySessionRepository();
    const sms = new FakeSmsProvider();
    const deps = {
      otpRepository,
      userRepository,
      sessionRepository,
      smsProvider: sms,
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: OTP_SECRET,
      jwtSecret: JWT_SECRET,
    };

    const calls: string[] = [];
    const req = await requestOtp(deps, { phone: PHONE });
    const code = sms.lastCode(PHONE) ?? '';
    expect(code).toMatch(/^\d{6}$/);
    expect(req.expiresInSec).toBe(300);

    const result = await verifyOtp(
      {
        ...deps,
        provisionNewUser: async ({ userId }) => {
          calls.push(userId);
        },
      },
      { phone: PHONE, code },
    );

    expect(result.isNewUser).toBe(true);
    expect(calls).toEqual([result.userId]);
  });

  it('does not fail when the hook is absent', async () => {
    const otpRepository = new InMemoryOtpRepository();
    const userRepository = new InMemoryUserRepository();
    const sessionRepository = new InMemorySessionRepository();
    const sms = new FakeSmsProvider();
    const deps = {
      otpRepository,
      userRepository,
      sessionRepository,
      smsProvider: sms,
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: OTP_SECRET,
      jwtSecret: JWT_SECRET,
    };
    await requestOtp(deps, { phone: PHONE });
    const code = sms.lastCode(PHONE) ?? '';
    const result = await verifyOtp(deps, { phone: PHONE, code });
    expect(result.accessToken.length).toBeGreaterThan(20);
  });
});
