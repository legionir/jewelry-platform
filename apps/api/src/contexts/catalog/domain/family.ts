/**
 * Catalog context — entity «خانواده محصول» (Family).
 *
 * خانواده بالاترین سطح دسته‌بندی کاتالوگ است (مثلاً «انگشتر طلا»، «گردنبند طلا»).
 * هر خانواده به یک سازمان (tenant) تعلق دارد و کد آن در سازمان یکتاست.
 */

import { CatalogError } from './errors.js';

/** قواعد اعتبارسنجی کد و نام خانواده. */
export const FAMILY_CODE_MAX_LENGTH = 64;
export const FAMILY_NAME_MIN_LENGTH = 2;
export const FAMILY_NAME_MAX_LENGTH = 200;
/** فقط حروف لاتین کوچک، اعداد و خط تیره؛ شروع و پایان با حرف/عدد. */
export const FAMILY_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** خطای کد خانواده نامعتبر. */
export class InvalidFamilyCodeError extends CatalogError {
  constructor(code: string) {
    super('INVALID_FAMILY_CODE', `کد خانواده نامعتبر است: ${code}`);
  }
}

/** خطای نام خانواده نامعتبر. */
export class InvalidFamilyNameError extends CatalogError {
  constructor() {
    super('INVALID_FAMILY_NAME', 'نام خانواده نامعتبر است.');
  }
}

/** entity خانواده محصول. */
export interface Family {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت خانواده جدید. */
export interface CreateFamilyInput {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
  createdAt?: Date;
}

/** نرمال‌سازی کد: حذف فاصله لبه‌ها و تبدیل به حروف کوچک. */
export function normalizeFamilyCode(code: string): string {
  return code.trim().toLowerCase();
}

/** آیا کد خانواده از نظر قالب معتبر است؟ (یکتایی در repository بررسی می‌شود) */
export function isValidFamilyCode(code: string): boolean {
  return (
    code.length > 0 &&
    code.length <= FAMILY_CODE_MAX_LENGTH &&
    FAMILY_CODE_PATTERN.test(code)
  );
}

/** ساخت خانواده محصول با اعتبارسنجی کد و نام. */
export function createFamily(input: CreateFamilyInput): Family {
  const code = normalizeFamilyCode(input.code);
  if (!isValidFamilyCode(code)) {
    throw new InvalidFamilyCodeError(input.code);
  }
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < FAMILY_NAME_MIN_LENGTH || name.length > FAMILY_NAME_MAX_LENGTH) {
    throw new InvalidFamilyNameError();
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    code,
    name,
    description: input.description?.trim() ?? '',
    isActive: input.isActive ?? true,
    createdAt: input.createdAt ?? new Date(),
  };
}
