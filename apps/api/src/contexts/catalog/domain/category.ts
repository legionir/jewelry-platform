/**
 * Catalog context — entity «دسته‌بندی» (Category).
 *
 * دسته‌بندی به یک برند تعلق دارد (هر برند چند دسته‌بندی دارد) و هر محصول
 * (SKU) دقیقاً یک دسته‌بندی دارد. کد دسته‌بندی در سازمان یکتاست.
 */

import { CatalogError } from './errors.js';

/** قواعد اعتبارسنجی کد و نام دسته‌بندی. */
export const CATEGORY_CODE_MAX_LENGTH = 64;
export const CATEGORY_NAME_MIN_LENGTH = 2;
export const CATEGORY_NAME_MAX_LENGTH = 200;
/** فقط حروف لاتین کوچک، اعداد و خط تیره؛ شروع و پایان با حرف/عدد. */
export const CATEGORY_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** خطای کد دسته‌بندی نامعتبر. */
export class InvalidCategoryCodeError extends CatalogError {
  constructor(code: string) {
    super('INVALID_CATEGORY_CODE', `کد دسته‌بندی نامعتبر است: ${code}`);
  }
}

/** خطای نام دسته‌بندی نامعتبر. */
export class InvalidCategoryNameError extends CatalogError {
  constructor() {
    super('INVALID_CATEGORY_NAME', 'نام دسته‌بندی نامعتبر است.');
  }
}

/** entity دسته‌بندی. */
export interface Category {
  readonly id: string;
  readonly organizationId: string;
  readonly brandId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت دسته‌بندی جدید. */
export interface CreateCategoryInput {
  id: string;
  organizationId: string;
  brandId: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
  createdAt?: Date;
}

/** نرمال‌سازی کد: حذف فاصله لبه‌ها و تبدیل به حروف کوچک. */
export function normalizeCategoryCode(code: string): string {
  return code.trim().toLowerCase();
}

/** آیا کد دسته‌بندی از نظر قالب معتبر است؟ (یکتایی در repository بررسی می‌شود) */
export function isValidCategoryCode(code: string): boolean {
  return (
    code.length > 0 &&
    code.length <= CATEGORY_CODE_MAX_LENGTH &&
    CATEGORY_CODE_PATTERN.test(code)
  );
}

/** ساخت دسته‌بندی با اعتبارسنجی کد و نام. */
export function createCategory(input: CreateCategoryInput): Category {
  const code = normalizeCategoryCode(input.code);
  if (!isValidCategoryCode(code)) {
    throw new InvalidCategoryCodeError(input.code);
  }
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < CATEGORY_NAME_MIN_LENGTH || name.length > CATEGORY_NAME_MAX_LENGTH) {
    throw new InvalidCategoryNameError();
  }
  if (input.brandId.trim().length === 0) {
    throw new CatalogError('CATEGORY_BRAND_REQUIRED', 'دسته‌بندی باید به یک برند تعلق داشته باشد.');
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    brandId: input.brandId,
    code,
    name,
    description: input.description?.trim() ?? '',
    isActive: input.isActive ?? true,
    createdAt: input.createdAt ?? new Date(),
  };
}
