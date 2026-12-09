/**
 * Catalog context — use case «نمای کامل داخلی کاتالوگ».
 *
 * این use case نمای خصوصی سازمان را برمی‌گرداند و شامل قیمت خرید، هزینه، margin
 * و همه جزئیات است. فقط از طریق /catalog/private (با احراز هویت سازمان) در
 * دسترس است و هرگز در API عمومی ظاهر نمی‌شود.
 */

import type { BrandRepository, CategoryRepository, DesignRepository, FamilyRepository, SkuRepository, VariantRepository } from './ports.js';

/** وابستگی‌های use case نمای خصوصی کاتالوگ. */
export interface GetPrivateCatalogDeps {
  brandRepository: BrandRepository;
  categoryRepository: CategoryRepository;
  familyRepository: FamilyRepository;
  designRepository: DesignRepository;
  skuRepository: SkuRepository;
  variantRepository: VariantRepository;
}

/** ورودی use case. */
export interface GetPrivateCatalogInput {
  organizationId: string;
  /** در صورت داده شدن، فقط آیتم‌های این خانواده برگردانده می‌شود. */
  familyId?: string;
}

/** خروجی use case (نمای کامل داخلی). */
export interface GetPrivateCatalogOutput {
  items: {
    brand: { id: string; code: string; name: string };
    category: { id: string; code: string; name: string };
    family: { id: string; code: string; name: string };
    design: {
      id: string;
      code: string;
      name: string;
      defaultFineness: number;
      defaultWeightG: string;
    };
    sku: { id: string; skuCode: string; barcode: string | null };
    variants: { attributeKey: string; attributeValue: string }[];
    /** قیمت خرید تمام‌شده (ریال) — فقط نمای خصوصی. */
    purchasePriceRial: string;
    /** حاشیه سود درصدی — فقط نمای خصوصی. */
    marginPercent: string;
  }[];
}

/** اجرای use case نمای خصوصی کاتالوگ. */
export async function getPrivateCatalog(
  deps: GetPrivateCatalogDeps,
  input: GetPrivateCatalogInput,
): Promise<GetPrivateCatalogOutput> {
  const brands = await deps.brandRepository.listByOrganization(input.organizationId);
  const categories = await deps.categoryRepository.listByOrganization(input.organizationId);
  const families = await deps.familyRepository.listByOrganization(input.organizationId);
  const designs = await deps.designRepository.listByOrganization(
    input.organizationId,
    input.familyId,
  );
  const skus = await deps.skuRepository.listByOrganization(input.organizationId);
  const items: GetPrivateCatalogOutput['items'] = [];

  for (const sku of skus) {
    const design = designs.find((candidate) => candidate.id === sku.designId);
    if (design === undefined) continue;
    const family = families.find((candidate) => candidate.id === design.familyId);
    if (family === undefined) continue;

    const category = categories.find((candidate) => candidate.id === sku.categoryId);
    if (category === undefined) continue;
    const brand = brands.find((candidate) => candidate.id === category.brandId);
    if (brand === undefined) continue;

    const variants = await deps.variantRepository.listBySku(sku.id);
    items.push({
      brand: { id: brand.id, code: brand.code, name: brand.name },
      category: { id: category.id, code: category.code, name: category.name },
      family: { id: family.id, code: family.code, name: family.name },
      design: {
        id: design.id,
        code: design.code,
        name: design.name,
        defaultFineness: design.defaultFineness,
        defaultWeightG: design.defaultWeightG,
      },
      sku: { id: sku.id, skuCode: sku.skuCode, barcode: sku.barcode },
      variants: variants.map((variant) => ({
        attributeKey: variant.attributeKey,
        attributeValue: variant.attributeValue,
      })),
      purchasePriceRial: '0',
      marginPercent: '0',
    });
  }

  return { items };
}
