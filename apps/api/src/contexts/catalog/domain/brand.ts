/**
 * Catalog context — entity «برند» (Brand).
 *
 * برند مالک مجموعه‌ای از دسته‌بندی‌هاست (مثلاً «طلای تبریز»، «گالری میلاد»).
 * هر برند به یک سازمان (tenant) تعلق دارد و کد آن در سازمان یکتاست.
 */

import { CatalogError } from './errors.js';

/** قواعد اعتبارسنجی کد و نام برند. */
export const BRAND_CODE_MAX_LENGTH = 64;
export const BRAND_NAME_MIN_LENGTH = 2;
export const BRAND_NAME_MAX_LENGTH = 200;
/** فقط حروف لاتین کوچک، اعداد و خط تیره؛ شروع و پایان با حرف/عدد. */
export const BRAND_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** خطای کد برند نامعتبر. */
export class InvalidBrandCodeError extends CatalogError {
  constructor(code: string) {
    super('INVALID_BRAND_CODE', `کد برند نامعتبر است: ${code}`);
  }
}

/** خطای نام برند نامعتبر. */
export class InvalidBrandNameError extends CatalogError {
  constructor() {
    super('INVALID_BRAND_NAME', 'نام برند نامعتبر است.');
  }
}

/** entity برند. */
export interface Brand {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت برند جدید. */
export interface CreateBrandInput {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
  createdAt?: Date;
}

/** نرمال‌سازی کد: حذف فاصله لبه‌ها و تبدیل به حروف کوچک. */
export function normalizeBrandCode(code: string): string {
  return code.trim().toLowerCase();
}

/** آیا کد برند از نظر قالب معتبر است؟ (یکتایی در repository بررسی می‌شود) */
export function isValidBrandCode(code: string): boolean {
  return (
    code.length > 0 &&
    code.length <= BRAND_CODE_MAX_LENGTH &&
    BRAND_CODE_PATTERN.test(code)
  );
}

/** ساخت برند با اعتبارسنجی کد و نام. */
export function createBrand(input: CreateBrandInput): Brand {
  const code = normalizeBrandCode(input.code);
  if (!isValidBrandCode(code)) {
    throw new InvalidBrandCodeError(input.code);
  }
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < BRAND_NAME_MIN_LENGTH || name.length > BRAND_NAME_MAX_LENGTH) {
    throw new InvalidBrandNameError();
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
