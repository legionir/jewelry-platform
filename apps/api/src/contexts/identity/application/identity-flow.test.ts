/**
 * تست‌های یکپارچه جریان identity با repositoryهای in-memory (بدون PostgreSQL).
 *
 * پوشش: درخواست OTP، تأیید و صدور توکن، rotation و نامعتبر شدن توکن قدیمی،
 * logout، logout-all، و محدودیت تلاش OTP.
 */

import { describe, expect, it } from 'vitest';
import { requestOtp } from './request-otp.js';
import { verifyOtp } from './verify-otp.js';
import { refreshSession } from './refresh-session.js';
import { logout, logoutAll } from './logout.js';
import { systemClock, uuidGenerator } from './ports.js';
import {
  InMemoryOtpRepository,
  InMemorySessionRepository,
  InMemoryUserRepository,
} from '../infrastructure/in-memory.repositories.js';
import { FakeSmsProvider } from '../infrastructure/sms-provider.js';
import { verifyAccessToken } from '../domain/jwt.js';
import { hashRefreshToken } from '../domain/session.js';
import { OtpInvalidError, OtpRateLimitError } from '../domain/errors.js';

const OTP_SECRET = 'test-otp-pepper';
const JWT_SECRET = 'test-jwt-secret-that-is-long-enough!!';
const PHONE = '09121234567';

interface Harness {
  otpRepo: InMemoryOtpRepository;
  userRepo: InMemoryUserRepository;
  sessionRepo: InMemorySessionRepository;
  sms: FakeSmsProvider;
}

function buildHarness(): Harness {
  return {
    otpRepo: new InMemoryOtpRepository(),
    userRepo: new InMemoryUserRepository(),
    sessionRepo: new InMemorySessionRepository(),
    sms: new FakeSmsProvider(),
  };
}

async function requestAndVerify(h: Harness) {
  await requestOtp(
    {
      otpRepository: h.otpRepo,
      smsProvider: h.sms,
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: OTP_SECRET,
    },
    { phone: PHONE },
  );
  const code = h.sms.lastCode(PHONE);
  if (code === undefined) {
    throw new Error('no otp code sent');
  }
  return verifyOtp(
    {
      otpRepository: h.otpRepo,
      userRepository: h.userRepo,
      sessionRepository: h.sessionRepo,
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: OTP_SECRET,
      jwtSecret: JWT_SECRET,
    },
    { phone: PHONE, code },
  );
}

describe('OTP flow', () => {
  it('درخواست و تأیید کد، کاربر و نشست می‌سازد و توکن صادر می‌کند', async () => {
    const h = buildHarness();
    const result = await requestAndVerify(h);

    expect(result.isNewUser).toBe(true);
    expect(result.accessToken.split('.').length).toBe(3);
    expect(result.refreshToken.length).toBeGreaterThan(20);

    const access = verifyAccessToken(result.accessToken, JWT_SECRET);
    expect(access.ok).toBe(true);
    if (access.ok) {
      expect(access.claims.sub).toBe(result.userId);
      expect(access.claims.phone).toBe(PHONE);
    }

    // کاربر با وضعیت فعال ساخته شده است.
    const user = h.userRepo.get(result.userId);
    expect(user?.status).toBe('active');
    expect(user?.phone).toBe(PHONE);
  });

  it('کد نادرست رد و شمارنده تلاش افزایش می‌یابد', async () => {
    const h = buildHarness();
    await requestOtp(
      {
        otpRepository: h.otpRepo,
        smsProvider: h.sms,
        clock: systemClock,
        idGenerator: uuidGenerator,
        otpSecret: OTP_SECRET,
      },
      { phone: PHONE },
    );

    await expect(
      verifyOtp(
        {
          otpRepository: h.otpRepo,
          userRepository: h.userRepo,
          sessionRepository: h.sessionRepo,
          clock: systemClock,
          idGenerator: uuidGenerator,
          otpSecret: OTP_SECRET,
          jwtSecret: JWT_SECRET,
        },
        { phone: PHONE, code: '000000' },
      ),
    ).rejects.toBeInstanceOf(OtpInvalidError);

    // challenge هنوز فعال است اما attempts=1.
    const active = await h.otpRepo.findActive(PHONE, 'login', new Date());
    expect(active?.attempts).toBe(1);
    expect(active?.consumedAt).toBeNull();
  });

  it('پس از تأیید موفق، کد مصرف می‌شود و دوباره قابل استفاده نیست', async () => {
    const h = buildHarness();
    await requestAndVerify(h);

    const active = await h.otpRepo.findActive(PHONE, 'login', new Date());
    expect(active).toBeNull();
  });

  it('سقف ۳ درخواست در ۱۰ دقیقه اعمال می‌شود', async () => {
    const h = buildHarness();
    const deps = {
      otpRepository: h.otpRepo,
      smsProvider: h.sms,
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: OTP_SECRET,
    };

    await requestOtp(deps, { phone: PHONE });
    await requestOtp(deps, { phone: PHONE });
    await requestOtp(deps, { phone: PHONE });

    await expect(requestOtp(deps, { phone: PHONE })).rejects.toBeInstanceOf(OtpRateLimitError);
  });
});

describe('refresh rotation', () => {
  it('توکن قدیمی پس از rotation نامعتبر می‌شود', async () => {
    const h = buildHarness();
    const first = await requestAndVerify(h);

    const second = await refreshSession(
      {
        sessionRepository: h.sessionRepo,
        userRepository: h.userRepo,
        clock: systemClock,
        idGenerator: uuidGenerator,
        jwtSecret: JWT_SECRET,
      },
      { refreshToken: first.refreshToken },
    );

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.userId).toBe(first.userId);

    // استفاده مجدد از توکن قدیمی شکست می‌خورد.
    await expect(
      refreshSession(
        {
          sessionRepository: h.sessionRepo,
          userRepository: h.userRepo,
          clock: systemClock,
          idGenerator: uuidGenerator,
          jwtSecret: JWT_SECRET,
        },
        { refreshToken: first.refreshToken },
      ),
    ).rejects.toThrow();

    // توکن جدید همچنان معتبر است.
    const third = await refreshSession(
      {
        sessionRepository: h.sessionRepo,
        userRepository: h.userRepo,
        clock: systemClock,
        idGenerator: uuidGenerator,
        jwtSecret: JWT_SECRET,
      },
      { refreshToken: second.refreshToken },
    );
    expect(third.refreshToken).not.toBe(second.refreshToken);
  });

  it('توکن تصادفی نامعتبر رد می‌شود', async () => {
    const h = buildHarness();
    await expect(
      refreshSession(
        {
          sessionRepository: h.sessionRepo,
          userRepository: h.userRepo,
          clock: systemClock,
          idGenerator: uuidGenerator,
          jwtSecret: JWT_SECRET,
        },
        { refreshToken: 'totally-unknown-token-value' },
      ),
    ).rejects.toThrow();
  });
});

describe('logout', () => {
  it('نشست جاری باطل و refresh token آن نامعتبر می‌شود', async () => {
    const h = buildHarness();
    const session = await requestAndVerify(h);

    const result = await logout(
      { sessionRepository: h.sessionRepo, clock: systemClock },
      { refreshToken: session.refreshToken },
    );
    expect(result.revoked).toBe(true);

    await expect(
      refreshSession(
        {
          sessionRepository: h.sessionRepo,
          userRepository: h.userRepo,
          clock: systemClock,
          idGenerator: uuidGenerator,
          jwtSecret: JWT_SECRET,
        },
        { refreshToken: session.refreshToken },
      ),
    ).rejects.toThrow();
  });

  it('logout با توکن ناشناخته هم موفق (idempotent) اعلام می‌شود', async () => {
    const h = buildHarness();
    const result = await logout(
      { sessionRepository: h.sessionRepo, clock: systemClock },
      { refreshToken: 'unknown-token-value-1234' },
    );
    expect(result.revoked).toBe(false);
  });
});

describe('logout-all', () => {
  it('همه نشست‌های کاربر باطل می‌شوند', async () => {
    const h = buildHarness();
    const s1 = await requestAndVerify(h);
    const s2 = await requestAndVerify(h);

    const result = await logoutAll(
      { sessionRepository: h.sessionRepo, clock: systemClock },
      { userId: s1.userId },
    );
    expect(result.revokedCount).toBeGreaterThanOrEqual(2);

    for (const token of [s1.refreshToken, s2.refreshToken]) {
      await expect(
        refreshSession(
          {
            sessionRepository: h.sessionRepo,
            userRepository: h.userRepo,
            clock: systemClock,
            idGenerator: uuidGenerator,
            jwtSecret: JWT_SECRET,
          },
          { refreshToken: token },
        ),
      ).rejects.toThrow();
    }
  });
});

describe('hashRefreshToken', () => {
  it('توکن خام در هش ظاهر نمی‌شود', () => {
    const token = 'a-very-secret-refresh-token';
    const hash = hashRefreshToken(token);
    expect(hash).not.toContain(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
