/**
 * Identity context — محدودیت نرخ ارسال OTP.
 *
 * قاعده: حداکثر ۳ درخواست کد برای هر شماره در ۱۰ دقیقه.
 * این محدودیت مستقل از rate limit سطح HTTP (@fastify/rate-limit) است و روی
 * دامنه اعمال می‌شود تا حتی با تغییر IP هم اعتبار داشته باشد.
 */

import { OtpRateLimitError } from '../domain/errors.js';
import type { Clock, OtpRepository } from './ports.js';

/** حداکثر درخواست مجاز در پنجره زمانی. */
export const OTP_REQUEST_LIMIT = 3;

/** طول پنجره زمانی به میلی‌ثانیه (۱۰ دقیقه). */
export const OTP_REQUEST_WINDOW_MS = 10 * 60 * 1000;

/**
 * بررسی و اعمال سقف درخواست OTP برای یک شماره.
 * در صورت عبور از سقف، خطای 429 با زمان انتظار پرتاب می‌شود.
 */
export async function enforceOtpRequestLimit(input: {
  otpRepository: OtpRepository;
  clock: Clock;
  phone: string;
  purpose: string;
}): Promise<void> {
  const now = input.clock.now();
  const since = new Date(now.getTime() - OTP_REQUEST_WINDOW_MS);

  const recentCount = await input.otpRepository.countRecent(
    input.phone,
    input.purpose,
    since,
  );

  if (recentCount >= OTP_REQUEST_LIMIT) {
    // زمان انتظار تقریبی تا آزاد شدن پنجره.
    const retryAfterSeconds = Math.max(1, Math.ceil(OTP_REQUEST_WINDOW_MS / 1000));
    throw new OtpRateLimitError(retryAfterSeconds);
  }
}
