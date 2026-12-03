/**
 * تست‌های value object OTP (بدون پایگاه‌داده).
 */

import { describe, expect, it } from 'vitest';
import {
  OTP_MAX_ATTEMPTS,
  generateOtpCode,
  hashOtpCode,
  isOtpExpired,
  isOtpLocked,
  otpHashMatches,
  verifyOtpCode,
} from './otp.js';

const SECRET = 'test-otp-pepper-secret';

describe('generateOtpCode', () => {
  it('همیشه ۶ رقم است', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateOtpCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });
});

describe('hashOtpCode', () => {
  it('هش پایدار و وابسته به secret است', () => {
    const h1 = hashOtpCode('123456', SECRET);
    const h2 = hashOtpCode('123456', SECRET);
    const h3 = hashOtpCode('123456', 'other-secret');
    const h4 = hashOtpCode('654321', SECRET);

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).not.toBe(h4);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });

  it('کد خام در هش ظاهر نمی‌شود', () => {
    const hash = hashOtpCode('123456', SECRET);
    expect(hash).not.toContain('123456');
  });
});

describe('otpHashMatches', () => {
  it('تطبیق درست/غلط را تشخیص می‌دهد', () => {
    const hash = hashOtpCode('000000', SECRET);
    expect(otpHashMatches(hashOtpCode('000000', SECRET), hash)).toBe(true);
    expect(otpHashMatches(hashOtpCode('000001', SECRET), hash)).toBe(false);
  });
});

describe('انقضا', () => {
  it('کد منقضی‌شده رد می‌شود', () => {
    const expiresAt = new Date('2024-01-01T00:05:00Z');
    const now = new Date('2024-01-01T00:06:00Z');
    expect(isOtpExpired(expiresAt, now)).toBe(true);
    expect(isOtpExpired(expiresAt, new Date('2024-01-01T00:04:59Z'))).toBe(false);
  });

  it('verifyOtpCode دلیل expired برمی‌گرداند', () => {
    const result = verifyOtpCode({
      code: '123456',
      codeHash: hashOtpCode('123456', SECRET),
      secret: SECRET,
      expiresAt: new Date('2024-01-01T00:00:00Z'),
      attempts: 0,
      now: new Date('2024-01-01T00:10:00Z'),
    });
    expect(result).toEqual({ ok: false, reason: 'expired' });
  });
});

describe('محدودیت تلاش', () => {
  it('پس از ۵ تلاش قفل می‌شود', () => {
    expect(isOtpLocked(OTP_MAX_ATTEMPTS - 1)).toBe(false);
    expect(isOtpLocked(OTP_MAX_ATTEMPTS)).toBe(true);
    expect(isOtpLocked(OTP_MAX_ATTEMPTS + 1)).toBe(true);
  });

  it('verifyOtpCode پس از سقف تلاش reason=locked می‌دهد حتی با کد درست', () => {
    const result = verifyOtpCode({
      code: '123456',
      codeHash: hashOtpCode('123456', SECRET),
      secret: SECRET,
      expiresAt: new Date('2999-01-01T00:00:00Z'),
      attempts: OTP_MAX_ATTEMPTS,
      now: new Date('2024-01-01T00:00:00Z'),
    });
    expect(result).toEqual({ ok: false, reason: 'locked' });
  });
});

describe('verifyOtpCode', () => {
  it('کد درست در بازه اعتبار پذیرفته می‌شود', () => {
    const result = verifyOtpCode({
      code: '123456',
      codeHash: hashOtpCode('123456', SECRET),
      secret: SECRET,
      expiresAt: new Date('2999-01-01T00:00:00Z'),
      attempts: 0,
      now: new Date('2024-01-01T00:00:00Z'),
    });
    expect(result).toEqual({ ok: true });
  });

  it('کد نادرست reason=mismatch می‌دهد', () => {
    const result = verifyOtpCode({
      code: '999999',
      codeHash: hashOtpCode('123456', SECRET),
      secret: SECRET,
      expiresAt: new Date('2999-01-01T00:00:00Z'),
      attempts: 0,
      now: new Date('2024-01-01T00:00:00Z'),
    });
    expect(result).toEqual({ ok: false, reason: 'mismatch' });
  });
});
