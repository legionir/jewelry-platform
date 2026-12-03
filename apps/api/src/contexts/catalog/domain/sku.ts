/**
 * Catalog context — entity «واحد فروش قابل شمارش» (SKU).
 *
 * SKU نمونه قابل فروش یک طرح است و کد آن در سازمان یکتاست. واریانت‌های SKU
 * (سایز، رنگ و ...) در entity جداگانه نگهداری می‌شوند.
 */

import { CatalogError } from './errors.js';

/** قواعد اعتبارسنجی کد SKU. */
export const SKU_CODE_MAX_LENGTH = 64;
export const BARCODE_MAX_LENGTH = 64;
/** فقط حروف لاتین، اعداد و خط تیره؛ شروع و پایان با حرف/عدد. */
export const SKU_CODE_PATTERN = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

/** خطای کد SKU نامعتبر. */
export class InvalidSkuCodeError extends CatalogError {
  constructor(skuCode: string) {
    super('INVALID_SKU_CODE', `کد SKU نامعتبر است: ${skuCode}`);
  }
}

/** entity واحد فروش. */
export interface Sku {
  readonly id: string;
  readonly organizationId: string;
  readonly designId: string;
  /** کد یکتای SKU در سازمان (ASCII قابل کپی). */
  readonly skuCode: string;
  /** بارکد اختیاری (مثلاً EAN-13). */
  readonly barcode: string | null;
  readonly description: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت SKU جدید. */
export interface CreateSkuInput {
  id: string;
  organizationId: string;
  designId: string;
  skuCode: string;
  barcode?: string | null;
  description?: string;
  isActive?: boolean;
  createdAt?: Date;
}

/** آیا کد SKU از نظر قالب معتبر است؟ (یکتایی در repository بررسی می‌شود) */
export function isValidSkuCode(skuCode: string): boolean {
  return skuCode.length > 0 && skuCode.length <= SKU_CODE_MAX_LENGTH && SKU_CODE_PATTERN.test(skuCode);
}

/**
 * ساخت SKU با اعتبارسنجی کد.
 * یکتایی skuCode در سازمان مسئولیت لایه application است (بررسی repository).
 */
export function createSku(input: CreateSkuInput): Sku {
  const skuCode = input.skuCode.trim();
  if (!isValidSkuCode(skuCode)) {
    throw new InvalidSkuCodeError(input.skuCode);
  }
  const barcode = input.barcode?.trim();
  if (barcode !== undefined && barcode !== null && barcode.length > BARCODE_MAX_LENGTH) {
    throw new InvalidSkuCodeError(input.skuCode);
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    designId: input.designId,
    skuCode,
    barcode: barcode === undefined || barcode.length === 0 ? null : barcode,
    description: input.description?.trim() ?? '',
    isActive: input.isActive ?? true,
    createdAt: input.createdAt ?? new Date(),
  };
}
