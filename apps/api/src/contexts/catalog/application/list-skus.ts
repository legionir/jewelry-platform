/**
 * Catalog context — use case «فهرست واحدهای فروش» (با فیلتر اختیاری طرح).
 */

import { DesignNotFoundError } from '../domain/errors.js';
import type { DesignRepository, SkuRepository } from './ports.js';

/** وابستگی‌های use case فهرست SKUها. */
export interface ListSkusDeps {
  skuRepository: SkuRepository;
  designRepository: DesignRepository;
}

/** ورودی use case. */
export interface ListSkusInput {
  organizationId: string;
  /** در صورت داده شدن، فقط SKUهای این طرح برگردانده می‌شود. */
  designId?: string;
}

/** خروجی use case. */
export interface ListSkusOutput {
  items: {
    id: string;
    designId: string;
    skuCode: string;
    barcode: string | null;
    description: string;
    isActive: boolean;
    createdAt: Date;
  }[];
}

/** اجرای use case فهرست واحدهای فروش. */
export async function listSkus(
  deps: ListSkusDeps,
  input: ListSkusInput,
): Promise<ListSkusOutput> {
  if (input.designId !== undefined) {
    const design = await deps.designRepository.findById(input.organizationId, input.designId);
    if (design === null) {
      throw new DesignNotFoundError(input.designId);
    }
  }
  const skus = await deps.skuRepository.listByOrganization(input.organizationId, input.designId);
  return {
    items: skus.map((sku) => ({
      id: sku.id,
      designId: sku.designId,
      skuCode: sku.skuCode,
      barcode: sku.barcode,
      description: sku.description,
      isActive: sku.isActive,
      createdAt: sku.createdAt,
    })),
  };
}
