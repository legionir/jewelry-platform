/**
 * Catalog context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context catalog. */
export class CatalogError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'CatalogError';
  }
}

/** خانواده محصول یافت نشد. */
export class FamilyNotFoundError extends CatalogError {
  constructor(id: string) {
    super('FAMILY_NOT_FOUND', `خانواده محصول یافت نشد: ${id}`, 404);
  }
}

/** طرح یافت نشد. */
export class DesignNotFoundError extends CatalogError {
  constructor(id: string) {
    super('DESIGN_NOT_FOUND', `طرح یافت نشد: ${id}`, 404);
  }
}

/** برند یافت نشد. */
export class BrandNotFoundError extends CatalogError {
  constructor(id: string) {
    super('BRAND_NOT_FOUND', `برند یافت نشد: ${id}`, 404);
  }
}

/** کد برند تکراری در سازمان. */
export class DuplicateBrandCodeError extends CatalogError {
  constructor(code: string) {
    super('DUPLICATE_BRAND_CODE', `کد برند قبلاً استفاده شده است: ${code}`, 409);
  }
}

/** دسته‌بندی یافت نشد. */
export class CategoryNotFoundError extends CatalogError {
  constructor(id: string) {
    super('CATEGORY_NOT_FOUND', `دسته‌بندی یافت نشد: ${id}`, 404);
  }
}

/** کد دسته‌بندی تکراری در سازمان. */
export class DuplicateCategoryCodeError extends CatalogError {
  constructor(code: string) {
    super('DUPLICATE_CATEGORY_CODE', `کد دسته‌بندی قبلاً استفاده شده است: ${code}`, 409);
  }
}

/** محصول بدون دسته‌بندی (هر محصول باید یک دسته‌بندی داشته باشد). */
export class CategoryRequiredError extends CatalogError {
  constructor() {
    super('CATEGORY_REQUIRED', 'هر محصول باید یک دسته‌بندی داشته باشد.');
  }
}

/** SKU یافت نشد. */
export class SkuNotFoundError extends CatalogError {
  constructor(id: string) {
    super('SKU_NOT_FOUND', `واحد فروش یافت نشد: ${id}`, 404);
  }
}

/** کد SKU تکراری در سازمان. */
export class DuplicateSkuCodeError extends CatalogError {
  constructor(skuCode: string) {
    super('DUPLICATE_SKU_CODE', `کد SKU قبلاً استفاده شده است: ${skuCode}`, 409);
  }
}

/** وزن نامعتبر (منفی یا خارج از قالب NUMERIC(20,6)). */
export class InvalidWeightError extends CatalogError {
  constructor(weightG: string) {
    super('INVALID_WEIGHT', `وزن نامعتبر است: ${weightG}`);
  }
}

/** عیار نامعتبر (باید بین 1 و 1000 بر مبنای 1000 باشد). */
export class InvalidFinenessError extends CatalogError {
  constructor(fineness: number) {
    super('INVALID_FINENESS', `عیار نامعتبر است (باید بین 1 و 1000 باشد): ${fineness}`);
  }
}

/**
 * نشت فیلد خصوصی به projection عمومی.
 * این خطا فقط توسط assertPublicSafe پرتاب می‌شود و نشانه نقض قرارداد
 * private/public projection است (هرگز نباید در پاسخ عمومی رخ دهد).
 */
export class PrivateFieldLeakError extends CatalogError {
  constructor(fields: readonly string[]) {
    super(
      'PRIVATE_FIELD_LEAK',
      `فیلدهای خصوصی در projection عمومی ظاهر شده‌اند: ${fields.join(', ')}`,
      500,
    );
  }
}
