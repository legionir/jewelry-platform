/**
 * Identity context — اعتبارهای generic (DATA_MODEL §2: identity.credentials).
 *
 * جدول credentials برای انواع اعتبار بلندمدت کاربر است (api_key / device /
 * service)؛ OTP خام یا password خام هرگز ذخیره نمی‌شود — فقط هش SHA-256.
 * نشست‌ها و challengeهای OTP سر جای خود هستند؛ این entity برای دسترسی‌های
 * برنامه‌ای (API key) و دستگاه‌های مورد اعتماد است.
 */

import { createHash, randomBytes } from 'node:crypto';
import { DomainError } from '../../../plugins/error-handler.js';

/** نوع اعتبار. */
export const CredentialType = {
  ApiKey: 'api_key',
  Device: 'device',
  Service: 'service',
} as const;

export type CredentialType = (typeof CredentialType)[keyof typeof CredentialType];

/** entity اعتبار. */
export interface Credential {
  readonly id: string;
  readonly userId: string;
  readonly type: CredentialType;
  /** هش secret؛ مقدار خام هرگز ذخیره نمی‌شود. */
  readonly secretHash: string;
  readonly label: string | null;
  readonly createdAt: Date;
  readonly rotatedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly revokedReason: string | null;
}

/** خطای دامنه اعتبار. */
export class CredentialError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'CredentialError';
  }
}

/** اعتبار یافت نشد یا متعلق به کاربر نیست. */
export class CredentialNotFoundError extends CredentialError {
  constructor() {
    super('CREDENTIAL_NOT_FOUND', 'اعتبار یافت نشد.', 404);
  }
}

/** شناسه کاربر جاری الزامی است. */
export class CredentialUserRequiredError extends CredentialError {
  constructor() {
    super('USER_REQUIRED', 'شناسه کاربر جاری الزامی است.', 401);
  }
}

/** تولید secret خام (فقط یک‌بار به مالک نمایش داده می‌شود). */
export function generateCredentialSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** هش SHA-256 یک secret برای ذخیره‌سازی. */
export function hashCredentialSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/** ورودی ساخت اعتبار. */
export interface CreateCredentialInput {
  id: string;
  userId: string;
  type: CredentialType;
  /** secret خام؛ داخل تابع هش می‌شود و نگه داشته نمی‌شود. */
  secret: string;
  label?: string | null;
  createdAt?: Date;
}

/** ساخت entity اعتبار از secret خام. */
export function createCredential(input: CreateCredentialInput): Credential {
  if (input.secret.length < 16) {
    throw new CredentialError('WEAK_SECRET', 'secret اعتبار کوتاه است.', 400);
  }
  return {
    id: input.id,
    userId: input.userId,
    type: input.type,
    secretHash: hashCredentialSecret(input.secret),
    label: input.label ?? null,
    createdAt: input.createdAt ?? new Date(),
    rotatedAt: null,
    revokedAt: null,
    revokedReason: null,
  };
}

/** بررسی secret در برابر هش ذخیره‌شده (باطل‌شده همیشه نامعتبر). */
export function verifyCredentialSecret(credential: Credential, secret: string): boolean {
  if (credential.revokedAt !== null) return false;
  return hashCredentialSecret(secret) === credential.secretHash;
}

/** باطل‌سازی اعتبار. */
export function revokeCredential(
  credential: Credential,
  reason: string,
  now?: Date,
): Credential {
  if (credential.revokedAt !== null) {
    throw new CredentialError('ALREADY_REVOKED', 'اعتبار قبلاً باطل شده است.', 409);
  }
  return { ...credential, revokedAt: now ?? new Date(), revokedReason: reason };
}

/** چرخش secret: هش جدید + ثبت زمان چرخش. */
export function rotateCredentialSecret(
  credential: Credential,
  newSecret: string,
  now?: Date,
): Credential {
  if (credential.revokedAt !== null) {
    throw new CredentialError('REVOKED', 'اعتبار باطل‌شده قابل چرخش نیست.', 409);
  }
  if (newSecret.length < 16) {
    throw new CredentialError('WEAK_SECRET', 'secret اعتبار کوتاه است.', 400);
  }
  return {
    ...credential,
    secretHash: hashCredentialSecret(newSecret),
    rotatedAt: now ?? new Date(),
  };
}
