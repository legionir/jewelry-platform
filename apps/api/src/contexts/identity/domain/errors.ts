/**
 * Identity context — خطاهای دامنه‌ای.
 * هر خطا یک code پایدار دارد که در پاسخ استاندارد {error:{code,message}} برمی‌گردد.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context identity. */
export class IdentityError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'IdentityError';
  }
}

/** شماره موبایل نامعتبر. */
export class InvalidPhoneError extends IdentityError {
  constructor() {
    super('INVALID_PHONE', 'شماره موبایل نامعتبر است.');
  }
}

/** سقف ارسال OTP در بازه زمانی پر شده است. */
export class OtpRateLimitError extends IdentityError {
  constructor(retryAfterSeconds: number) {
    super(
      'OTP_RATE_LIMITED',
      `تعداد درخواست‌های کد بیش از حد مجاز است. پس از ${retryAfterSeconds} ثانیه دوباره تلاش کنید.`,
      429,
    );
  }
}

/** کد OTP نامعتبر، منقضی یا قفل‌شده. */
export class OtpInvalidError extends IdentityError {
  constructor(reason: 'expired' | 'locked' | 'mismatch' | 'not_found') {
    const messages: Record<typeof reason, string> = {
      expired: 'کد یک‌بارمصرف منقضی شده است.',
      locked: 'تعداد تلاش‌ها بیش از حد مجاز است. کد جدید درخواست کنید.',
      mismatch: 'کد یک‌بارمصرف نادرست است.',
      not_found: 'کد یک‌بارمصرف فعالی یافت نشد. کد جدید درخواست کنید.',
    };
    super('OTP_INVALID', messages[reason]);
  }
}

/** کاربر مسدود یا حذف‌شده است و اجازه ورود ندارد. */
export class UserBlockedError extends IdentityError {
  constructor() {
    super('USER_BLOCKED', 'حساب کاربری شما فعال نیست.', 403);
  }
}

/** refresh token نامعتبر یا نشست باطل شده. */
export class InvalidRefreshTokenError extends IdentityError {
  constructor() {
    super('INVALID_REFRESH_TOKEN', 'نشست نامعتبر است. دوباره وارد شوید.', 401);
  }
}

/** access token نامعتبر یا منقضی. */
export class UnauthorizedError extends IdentityError {
  constructor() {
    super('UNAUTHORIZED', 'احراز هویت لازم است.', 401);
  }
}

/** ارائه‌دهنده پیامک بیرونی در دسترس نیست یا پاسخ نامعتبر داد (502). */
export class SmsProviderUnavailableError extends IdentityError {
  constructor(provider: string, reason: string) {
    super(
      'SMS_PROVIDER_UNAVAILABLE',
      `ارائه‌دهنده پیامک ${provider} در دسترس نیست: ${reason}`,
      502,
    );
    this.name = 'SmsProviderUnavailableError';
  }
}
