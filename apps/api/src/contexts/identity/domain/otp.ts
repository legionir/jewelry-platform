/**
 * Identity context — value object کد یک‌بارمصرف (OTP).
 *
 * امنیت:
 * - کد خام هرگز ذخیره نمی‌شود؛ فقط هش SHA-256 آن با یک secret (pepper) در DB می‌رود.
 * - حداکثر ۵ تلاش برای هر challenge مجاز است؛ پس از آن challenge مسدود می‌شود.
 * - کد پس از انقضا (پیش‌فرض ۵ دقیقه) دیگر قابل پذیرش نیست.
 */

import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/** طول کد OTP. */
export const OTP_LENGTH = 6;

/** حداکثر تلاش مجاز برای هر challenge. */
export const OTP_MAX_ATTEMPTS = 5;

/** مدت اعتبار کد به میلی‌ثانیه (پیش‌فرض ۵ دقیقه). */
export const OTP_TTL_MS = 5 * 60 * 1000;

/**
 * تولید یک کد ۶ رقمی تصادفی به‌صورت رشته (با حفظ صفرهای ابتدایی).
 * از randomInt استفاده می‌کنیم که منبع تصادفی امن رمزنگاری است.
 */
export function generateOtpCode(): string {
  // بازه [0, 1e6) و padStart تضمین می‌کند همیشه ۶ رقم باشد.
  return randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, '0');
}

/**
 * هش کردن کد OTP با SHA-256 و یک secret (pepper).
 * secret هرگز در DB ذخیره نمی‌شود؛ از env خوانده می‌شود.
 */
export function hashOtpCode(code: string, secret: string): string {
  return createHash('sha256').update(`${secret}:${code}`, 'utf8').digest('hex');
}

/** مقایسه امن زمان‌ثابت دو هش. */
export function otpHashMatches(expectedHash: string, actualHash: string): boolean {
  const a = Buffer.from(expectedHash, 'utf8');
  const b = Buffer.from(actualHash, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/** آیا challenge منقضی شده است؟ */
export function isOtpExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return now.getTime() >= expiresAt.getTime();
}

/** آیا سقف تلاش‌ها پر شده است؟ */
export function isOtpLocked(attempts: number): boolean {
  return attempts >= OTP_MAX_ATTEMPTS;
}

/**
 * بررسی صحت کد واردشده نسبت به یک challenge.
 * ترتیب بررسی: قفل‌شدن → انقضا → تطبیق هش.
 */
export type OtpVerifyOutcome =
  | { ok: true }
  | { ok: false; reason: 'locked' | 'expired' | 'mismatch' };

export function verifyOtpCode(input: {
  code: string;
  codeHash: string;
  secret: string;
  expiresAt: Date;
  attempts: number;
  now?: Date;
}): OtpVerifyOutcome {
  if (isOtpLocked(input.attempts)) {
    return { ok: false, reason: 'locked' };
  }
  if (isOtpExpired(input.expiresAt, input.now ?? new Date())) {
    return { ok: false, reason: 'expired' };
  }
  const candidate = hashOtpCode(input.code, input.secret);
  if (!otpHashMatches(candidate, input.codeHash)) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true };
}
