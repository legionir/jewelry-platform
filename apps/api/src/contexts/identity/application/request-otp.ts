/**
 * Identity context — use case «درخواست کد یک‌بارمصرف».
 *
 * جریان:
 * 1. نرمال‌سازی و اعتبارسنجی شماره موبایل.
 * 2. بررسی سقف درخواست (۳ در ۱۰ دقیقه).
 * 3. تولید کد ۶ رقمی و ذخیره «هش» آن در DB.
 * 4. ارسال کد خام با SmsProvider (هرگز در DB یا لاگ ذخیره نمی‌شود).
 */

import {
  OTP_TTL_MS,
  generateOtpCode,
  hashOtpCode,
} from '../domain/otp.js';
import { InvalidPhoneError, SmsProviderUnavailableError } from '../domain/errors.js';
import { enforceOtpRequestLimit } from './rate-limit.js';
import type { Clock, IdGenerator, OtpRepository, SmsProvider } from './ports.js';

/** هدف پیش‌فرض OTP در این use case. */
export const LOGIN_OTP_PURPOSE = 'login';

/** وابستگی‌های use case درخواست OTP. */
export interface RequestOtpDeps {
  otpRepository: OtpRepository;
  smsProvider: SmsProvider;
  clock: Clock;
  idGenerator: IdGenerator;
  /** secret برای هش کردن کد (pepper). */
  otpSecret: string;
  /**
   * فقط در محیط dev/test: کد خام در خروجی برگردانده می‌شود تا بدون
   * سرویس پیامک واقعی بتوان وارد شد. در production هرگز true نیست.
   */
  exposeDevCode?: boolean;
}

/** ورودی use case. */
export interface RequestOtpInput {
  phone: string;
}

/** خروجی use case (بدون افشای کد). */
export interface RequestOtpOutput {
  /** شماره نرمال‌شده. */
  phone: string;
  /** مدت اعتبار کد به ثانیه. */
  expiresInSec: number;
  /** فقط در dev/test: کد خام برای ورود بدون پیامک. */
  devCode?: string;
}

/**
 * نرمال‌سازی شماره موبایل ایران به E.164 بدون علامت +.
 * ورودی‌های پذیرفته: 09xxxxxxxxx ، +989xxxxxxxxx ، 989xxxxxxxxx ، 9xxxxxxxxx.
 */
export function normalizeIranMobile(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, '');
  let normalized: string;
  if (digits.startsWith('+98')) {
    normalized = `0${digits.slice(3)}`;
  } else if (digits.startsWith('98') && digits.length === 12) {
    normalized = `0${digits.slice(2)}`;
  } else if (digits.startsWith('09') && digits.length === 11) {
    normalized = digits;
  } else if (digits.startsWith('9') && digits.length === 10) {
    normalized = `0${digits}`;
  } else {
    return null;
  }

  return /^09\d{9}$/.test(normalized) ? normalized : null;
}

/** اجرای use case درخواست OTP. */
export async function requestOtp(
  deps: RequestOtpDeps,
  input: RequestOtpInput,
): Promise<RequestOtpOutput> {
  const phone = normalizeIranMobile(input.phone);
  if (phone === null) {
    throw new InvalidPhoneError();
  }

  await enforceOtpRequestLimit({
    otpRepository: deps.otpRepository,
    clock: deps.clock,
    phone,
    purpose: LOGIN_OTP_PURPOSE,
  });

  const now = deps.clock.now();
  const code = generateOtpCode();
  const codeHash = hashOtpCode(code, deps.otpSecret);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  const challengeId = deps.idGenerator.generate();
  await deps.otpRepository.create({
    id: challengeId,
    phone,
    codeHash,
    purpose: LOGIN_OTP_PURPOSE,
    expiresAt,
    createdAt: now,
  });

  // ارسال کد خام فقط از طریق provider؛ در FakeSmsProvider برای dev/test نگه داشته می‌شود.
  // اگر ارسال شکست بخورد، چالش ساخته‌شده باید rollback شود تا نه کد یتیمی باقی بماند
  // و نه سهمیهٔ rate-limit کاربر بیدلیل مصرف شود.
  try {
    await deps.smsProvider.sendOtp(phone, code);
  } catch (error) {
    await deps.otpRepository.deleteById(challengeId);
    if (error instanceof SmsProviderUnavailableError) {
      throw error;
    }
    throw new SmsProviderUnavailableError(
      'sms',
      error instanceof Error ? error.message : 'ارسال پیامک ناموفق بود.',
    );
  }

  const output: RequestOtpOutput = { phone, expiresInSec: Math.floor(OTP_TTL_MS / 1000) };
  if (deps.exposeDevCode === true) {
    output.devCode = code;
  }
  return output;
}
