/**
 * Catalog context — entity «واریانت SKU» (Variant).
 *
 * واریانت یک ویژگی قابل تمایز SKU است (مثلاً سایز ۱۸ یا رنگ زرد). هر SKU
 * می‌تواند چند واریانت داشته باشد؛ ترکیب (skuId, attributeKey) یکتاست.
 */

import { CatalogError } from './errors.js';

/** قواعد اعتبارسنجی کلید و مقدار واریانت. */
export const ATTRIBUTE_KEY_MAX_LENGTH = 64;
export const ATTRIBUTE_VALUE_MAX_LENGTH = 128;
export const ATTRIBUTE_KEY_PATTERN = /^[a-z0-9_]+$/;

/** خطای کلید واریانت نامعتبر. */
export class InvalidVariantAttributeError extends CatalogError {
  constructor(key: string) {
    super('INVALID_VARIANT_ATTRIBUTE', `کلید واریانت نامعتبر است: ${key}`);
  }
}

/** entity واریانت SKU. */
export interface Variant {
  readonly id: string;
  readonly skuId: string;
  /** کلید ویژگی (مثلاً size یا color). */
  readonly attributeKey: string;
  /** مقدار ویژگی (مثلاً 18 یا yellow). */
  readonly attributeValue: string;
  readonly createdAt: Date;
}

/** داده لازم برای افزودن واریانت. */
export interface AddVariantInput {
  id: string;
  skuId: string;
  attributeKey: string;
  attributeValue: string;
  createdAt?: Date;
}

/** افزودن واریانت به SKU با اعتبارسنجی کلید و مقدار. */
export function addVariant(input: AddVariantInput): Variant {
  const attributeKey = input.attributeKey.trim().toLowerCase();
  if (
    attributeKey.length === 0 ||
    attributeKey.length > ATTRIBUTE_KEY_MAX_LENGTH ||
    !ATTRIBUTE_KEY_PATTERN.test(attributeKey)
  ) {
    throw new InvalidVariantAttributeError(input.attributeKey);
  }
  const attributeValue = input.attributeValue.trim();
  if (attributeValue.length === 0 || attributeValue.length > ATTRIBUTE_VALUE_MAX_LENGTH) {
    throw new InvalidVariantAttributeError(input.attributeKey);
  }

  return {
    id: input.id,
    skuId: input.skuId,
    attributeKey,
    attributeValue,
    createdAt: input.createdAt ?? new Date(),
  };
}

/** فهرست واریانت‌های یک SKU (مرتب بر اساس کلید و مقدار). */
export function listVariants(variants: readonly Variant[], skuId: string): Variant[] {
  return variants
    .filter((variant) => variant.skuId === skuId)
    .sort(
      (a, b) =>
        a.attributeKey.localeCompare(b.attributeKey) ||
        a.attributeValue.localeCompare(b.attributeValue),
    );
}
