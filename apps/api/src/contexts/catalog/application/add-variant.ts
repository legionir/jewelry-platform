/**
 * Catalog context — use case «افزودن واریانت به SKU».
 */

import { addVariant } from '../domain/variant.js';
import { SkuNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, SkuRepository, VariantRepository } from './ports.js';

/** وابستگی‌های use case افزودن واریانت. */
export interface AddVariantDeps {
  variantRepository: VariantRepository;
  skuRepository: SkuRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface AddVariantInput {
  organizationId: string;
  skuId: string;
  attributeKey: string;
  attributeValue: string;
}

/** خروجی use case. */
export interface AddVariantOutput {
  id: string;
  skuId: string;
  attributeKey: string;
  attributeValue: string;
  createdAt: Date;
}

/** اجرای use case افزودن واریانت. */
export async function addVariantUseCase(
  deps: AddVariantDeps,
  input: AddVariantInput,
): Promise<AddVariantOutput> {
  const sku = await deps.skuRepository.findById(input.organizationId, input.skuId);
  if (sku === null) {
    throw new SkuNotFoundError(input.skuId);
  }

  const variant = addVariant({
    id: deps.idGenerator.generate(),
    skuId: input.skuId,
    attributeKey: input.attributeKey,
    attributeValue: input.attributeValue,
    createdAt: deps.clock.now(),
  });
  const saved = await deps.variantRepository.add(variant);
  return {
    id: saved.id,
    skuId: saved.skuId,
    attributeKey: saved.attributeKey,
    attributeValue: saved.attributeValue,
    createdAt: saved.createdAt,
  };
}
