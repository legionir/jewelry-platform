/**
 * Identity context — use case «تأیید کد یک‌بارمصرف».
 *
 * جریان:
 * 1. یافتن challenge فعال برای شماره.
 * 2. بررسی کد (قفل / انقضا / تطبیق هش) و مصرف آن در صورت صحت.
 * 3. ایجاد کاربر در صورت نبود، یا مسدودسازی در صورت وضعیت غیرمجاز.
 * 4. ایجاد نشست و صدور access token (JWT) و refresh token.
 */

import {
  generateRefreshToken,
  createSession,
  hashRefreshToken,
} from '../domain/session.js';
import { issueAccessToken } from '../domain/jwt.js';
import { verifyOtpCode } from '../domain/otp.js';
import {
  OtpInvalidError,
  UserBlockedError,
} from '../domain/errors.js';
import { isLoginAllowed, UserStatus } from '../domain/user.js';
import { LOGIN_OTP_PURPOSE, normalizeIranMobile } from './request-otp.js';
import type {
  Clock,
  IdGenerator,
  OtpRepository,
  SessionRepository,
  UserRepository,
} from './ports.js';

/** وابستگی‌های use case تأیید OTP. */
export interface VerifyOtpDeps {
  otpRepository: OtpRepository;
  userRepository: UserRepository;
  sessionRepository: SessionRepository;
  clock: Clock;
  idGenerator: IdGenerator;
  otpSecret: string;
  jwtSecret: string;
  /** مدت اعتبار refresh token (اختیاری؛ پیش‌فرض ۳۰ روز). */
  refreshTtlMs?: number;
  /** مدت اعتبار access token (اختیاری؛ پیش‌فرض ۱۵ دقیقه). */
  accessTtlMs?: number;
  /**
   * برای کاربر تازه‌ساخته‌شده: ساخت سازمان شخصی و عضویت owner تا کاربر
   * بدون عضویت رها نشود (وگرنه هیچ سازمانی برای انتخاب ندارد).
   */
  provisionNewUser?: (input: { userId: string; phone: string }) => Promise<void>;
}

/** ورودی use case. */
export interface VerifyOtpInput {
  phone: string;
  code: string;
  userAgent?: string | null;
  ip?: string | null;
}

/** خروجی use case. */
export interface VerifyOtpOutput {
  userId: string;
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  isNewUser: boolean;
}

/** اجرای use case تأیید OTP. */
export async function verifyOtp(
  deps: VerifyOtpDeps,
  input: VerifyOtpInput,
): Promise<VerifyOtpOutput> {
  const phone = normalizeIranMobile(input.phone);
  if (phone === null) {
    throw new OtpInvalidError('not_found');
  }

  const now = deps.clock.now();
  const challenge = await deps.otpRepository.findActive(phone, LOGIN_OTP_PURPOSE, now);
  if (challenge === null) {
    throw new OtpInvalidError('not_found');
  }

  const outcome = verifyOtpCode({
    code: input.code,
    codeHash: challenge.codeHash,
    secret: deps.otpSecret,
    expiresAt: challenge.expiresAt,
    attempts: challenge.attempts,
    now,
  });

  if (!outcome.ok) {
    // در هر تلاش ناموفق شمارنده افزایش می‌یابد تا پس از ۵ بار قفل شود.
    await deps.otpRepository.incrementAttempts(challenge.id);
    throw new OtpInvalidError(outcome.reason);
  }

  await deps.otpRepository.consume(challenge.id, now);

  // ایجاد یا بازیابی کاربر.
  let user = await deps.userRepository.findByPhone(phone);
  let isNewUser = false;
  if (user === null) {
    user = await deps.userRepository.create({
      id: deps.idGenerator.generate(),
      phone,
      phoneVerifiedAt: now,
    });
    isNewUser = true;
  }

  if (!isLoginAllowed(user)) {
    throw new UserBlockedError();
  }

  // هر کاربری که هیچ عضویتی ندارد (تازه یا قدیمی) سازمان شخصی + عضویت owner می‌گیرد
  // تا پس از ورود، سازمانی برای کار داشته باشد و درخواست‌ها 400 نگیرند.
  if (deps.provisionNewUser !== undefined) {
    await deps.provisionNewUser({ userId: user.id, phone: user.phone });
  }
  if (user.status !== UserStatus.Active) {
    await deps.userRepository.updateStatus(user.id, UserStatus.Active);
  }

  // ایجاد نشست و صدور توکن‌ها.
  const refreshToken = generateRefreshToken();
  const session = createSession({
    id: deps.idGenerator.generate(),
    userId: user.id,
    refreshToken,
    userAgent: input.userAgent ?? null,
    ip: input.ip ?? null,
    ...(deps.refreshTtlMs !== undefined ? { ttlMs: deps.refreshTtlMs } : {}),
    createdAt: now,
  });
  await deps.sessionRepository.create(session);

  const access = issueAccessToken({
    userId: user.id,
    phone: user.phone,
    secret: deps.jwtSecret,
    ...(deps.accessTtlMs !== undefined ? { ttlMs: deps.accessTtlMs } : {}),
    now,
  });

  return {
    userId: user.id,
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken,
    refreshTokenExpiresAt: session.expiresAt,
    isNewUser,
  };
}

/** برای استفاده در تست‌ها: هش یک refresh token. */
export { hashRefreshToken };
