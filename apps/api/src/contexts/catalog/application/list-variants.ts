/**
 * Catalog context — use case «فهرست واریانت‌های یک SKU».
 */

import { paginateCursor } from '../../../common-api/pagination.js';
import type { CursorPage, CursorPagingInput } from '../../../common-api/pagination.js';
import { listVariants } from '../domain/variant.js';
import { SkuNotFoundError } from '../domain/errors.js';
import type { SkuRepository, VariantRepository } from './ports.js';

/** وابستگی‌های use case فهرست واریانت‌ها. */
export interface ListVariantsDeps {
  variantRepository: VariantRepository;
  skuRepository: SkuRepository;
}

/** ورودی use case. */
export interface ListVariantsInput {
  organizationId: string;
  skuId: string;
  /** صفحه‌بندی کرسری اختیاری؛ بدون آن همه آیتم‌ها برمی‌گردد. */
  paging?: CursorPagingInput | undefined;
}

/** خروجی use case. */
export interface ListVariantsOutput extends CursorPage<{
  id: string;
  attributeKey: string;
  attributeValue: string;
  createdAt: Date;
}> {}

/** اجرای use case فهرست واریانت‌های SKU. */
export async function listVariantsUseCase(
  deps: ListVariantsDeps,
  input: ListVariantsInput,
): Promise<ListVariantsOutput> {
  const sku = await deps.skuRepository.findById(input.organizationId, input.skuId);
  if (sku === null) {
    throw new SkuNotFoundError(input.skuId);
  }
  const variants = listVariants(await deps.variantRepository.listBySku(input.skuId), input.skuId);
  const dtos = variants.map((variant) => ({
    id: variant.id,
    attributeKey: variant.attributeKey,
    attributeValue: variant.attributeValue,
    createdAt: variant.createdAt,
  }));
  return paginateCursor(dtos, input.paging);
}
