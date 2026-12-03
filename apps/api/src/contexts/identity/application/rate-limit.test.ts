/**
 * تست‌های محدودیت نرخ ارسال OTP (با repository در حافظه).
 */

import { describe, expect, it } from 'vitest';
import { enforceOtpRequestLimit, OTP_REQUEST_LIMIT } from './rate-limit.js';
import { InMemoryOtpRepository } from '../infrastructure/in-memory.repositories.js';
import { OtpRateLimitError } from '../domain/errors.js';
import type { Clock } from './ports.js';

function fixedClock(start: Date): Clock & { advance(ms: number): void } {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance(ms: number) {
      current += ms;
    },
  };
}

const PHONE = '09121234567';
const PURPOSE = 'login';

describe('enforceOtpRequestLimit', () => {
  it('تا سقف مجاز خطا نمی‌دهد', async () => {
    const repo = new InMemoryOtpRepository();
    const clock = fixedClock(new Date('2024-01-01T00:00:00Z'));

    // دو درخواست قبلی؛ سومی هنوز در سقف مجاز است.
    for (let i = 0; i < OTP_REQUEST_LIMIT - 1; i += 1) {
      await repo.create({
        id: `c${i}`,
        phone: PHONE,
        codeHash: `hash${i}`,
        purpose: PURPOSE,
        expiresAt: new Date(clock.now().getTime() + 300000),
        createdAt: clock.now(),
      });
    }

    await expect(
      enforceOtpRequestLimit({ otpRepository: repo, clock, phone: PHONE, purpose: PURPOSE }),
    ).resolves.toBeUndefined();
  });

  it('درخواست چهارم در پنجره ۱۰ دقیقه‌ای رد می‌شود (429)', async () => {
    const repo = new InMemoryOtpRepository();
    const clock = fixedClock(new Date('2024-01-01T00:00:00Z'));

    for (let i = 0; i < OTP_REQUEST_LIMIT; i += 1) {
      await repo.create({
        id: `c${i}`,
        phone: PHONE,
        codeHash: `hash${i}`,
        purpose: PURPOSE,
        expiresAt: new Date(clock.now().getTime() + 300000),
        createdAt: clock.now(),
      });
    }

    await expect(
      enforceOtpRequestLimit({ otpRepository: repo, clock, phone: PHONE, purpose: PURPOSE }),
    ).rejects.toBeInstanceOf(OtpRateLimitError);
  });

  it('پس از گذشت پنجره زمانی، شمارنده صفر می‌شود', async () => {
    const repo = new InMemoryOtpRepository();
    const clock = fixedClock(new Date('2024-01-01T00:00:00Z'));

    for (let i = 0; i < OTP_REQUEST_LIMIT; i += 1) {
      await repo.create({
        id: `c${i}`,
        phone: PHONE,
        codeHash: `hash${i}`,
        purpose: PURPOSE,
        expiresAt: new Date(clock.now().getTime() + 300000),
        createdAt: clock.now(),
      });
    }

    // ۱۱ دقیقه بعد.
    clock.advance(11 * 60 * 1000);

    await expect(
      enforceOtpRequestLimit({ otpRepository: repo, clock, phone: PHONE, purpose: PURPOSE }),
    ).resolves.toBeUndefined();
  });

  it('شمارش برای هر شماره جداگانه است', async () => {
    const repo = new InMemoryOtpRepository();
    const clock = fixedClock(new Date('2024-01-01T00:00:00Z'));

    for (let i = 0; i < OTP_REQUEST_LIMIT; i += 1) {
      await repo.create({
        id: `c${i}`,
        phone: '09331112233',
        codeHash: `hash${i}`,
        purpose: PURPOSE,
        expiresAt: new Date(clock.now().getTime() + 300000),
        createdAt: clock.now(),
      });
    }

    await expect(
      enforceOtpRequestLimit({ otpRepository: repo, clock, phone: PHONE, purpose: PURPOSE }),
    ).resolves.toBeUndefined();
  });
});
