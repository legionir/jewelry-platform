/**
 * Catalog context — use case «کشف عمومی کاتالوگ».
 *
 * این use case فقط projection عمومی برمی‌گرداند و هیچ فیلد خصوصی (قیمت خرید،
 * margin، هزینه داخلی) در خروجی ندارد. برای مصرف‌کننده بدون احراز هویت سازمان
 * در دسترس است.
 */

import { assertPublicSafe, toPublicProjection } from '../domain/projection.js';
import type { PrivateCatalogItem } from '../domain/projection.js';
import type { DesignRepository, FamilyRepository, SkuRepository, VariantRepository } from './ports.js';

/** وابستگی‌های use case کشف عمومی کاتالوگ. */
export interface GetPublicCatalogDeps {
  familyRepository: FamilyRepository;
  designRepository: DesignRepository;
  skuRepository: SkuRepository;
  variantRepository: VariantRepository;
}

/** ورودی use case. */
export interface GetPublicCatalogInput {
  /** در صورت داده شدن، فقط آیتم‌های این خانواده برگردانده می‌شود. */
  familyId?: string;
}

/** خروجی use case (فقط فیلدهای عمومی). */
export interface GetPublicCatalogOutput {
  items: ReturnType<typeof toPublicProjection>[];
}

/**
 * اجرای use case کشف عمومی کاتالوگ.
 * فقط خانواده‌ها/طرح‌ها/SKUهای فعال و عمومی در projection ظاهر می‌شوند.
 */
export async function getPublicCatalog(
  deps: GetPublicCatalogDeps,
  input: GetPublicCatalogInput,
): Promise<GetPublicCatalogOutput> {
  const families = await deps.familyRepository.listAll();
  const designs = await deps.designRepository.listAll(input.familyId);
  const skus = await deps.skuRepository.listAll();
  const items: ReturnType<typeof toPublicProjection>[] = [];

  for (const sku of skus) {
    if (!sku.isActive) continue;
    const design = designs.find((candidate) => candidate.id === sku.designId);
    if (design === undefined || !design.isActive) continue;
    const family = families.find((candidate) => candidate.id === design.familyId);
    if (family === undefined || !family.isActive) continue;

    const variants = await deps.variantRepository.listBySku(sku.id);
    const privateItem: PrivateCatalogItem = {
      family,
      design,
      sku,
      variants,
      purchasePriceRial: '0',
      costBreakdown: {},
      marginPercent: '0',
      internalNotes: '',
      supplierId: null,
    };
    const publicItem = toPublicProjection(privateItem);
    assertPublicSafe(publicItem);
    items.push(publicItem);
  }

  return { items };
}
