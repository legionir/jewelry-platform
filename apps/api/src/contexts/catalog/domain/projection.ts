/**
 * Catalog context — projection خصوصی/عمومی کاتالوگ.
 *
 * تصمیم غیرقابل مذاکره Master Prompt:
 *   «private listing هرگز در consumer API ظاهر نمی‌شود».
 *
 * دو نمای متمایز از یک آیتم کاتالوگ وجود دارد:
 * - PrivateCatalogItem: نمای کامل داخلی سازمان؛ شامل قیمت خرید، هزینه، margin
 *   و همه جزئیات. فقط برای سازمان مالک و از طریق /catalog/private (با احراز).
 * - PublicCatalogItem: نمای عمومی برای کشف توسط مصرف‌کننده؛ فقط family/design/
 *   SKU عمومی و بدون هیچ فیلد خصوصی. از طریق /catalog/public (بدون احراز).
 *
 * toPublicProjection تنها نقطه‌ای است که private → public تبدیل می‌کند و
 * assertPublicSafe تضمین می‌کند هیچ فیلد خصوصی در خروجی عمومی نباشد.
 */

import { PrivateFieldLeakError } from './errors.js';
import type { Brand } from './brand.js';
import type { Category } from './category.js';
import type { Family } from './family.js';
import type { Design } from './design.js';
import type { Sku } from './sku.js';
import type { Variant } from './variant.js';

/** فیلدهای خصوصی که هرگز نباید در projection عمومی ظاهر شوند. */
export const PRIVATE_FIELDS = [
  'purchasePriceRial',
  'costBreakdown',
  'marginPercent',
  'internalNotes',
  'supplierId',
  'costRial',
] as const;

export type PrivateField = (typeof PRIVATE_FIELDS)[number];

/** آیتم کامل داخلی کاتالوگ (نمای خصوصی سازمان). */
export interface PrivateCatalogItem {
  readonly brand: Brand;
  readonly category: Category;
  readonly family: Family;
  readonly design: Design;
  readonly sku: Sku;
  readonly variants: readonly Variant[];
  /** قیمت خرید تمام‌شده (ریال) — خصوصی. */
  readonly purchasePriceRial: string;
  /** تفکیک هزینه‌ها (اجرت، مالیات، ...) — خصوصی. */
  readonly costBreakdown: Readonly<Record<string, string>>;
  /** حاشیه سود درصدی — خصوصی. */
  readonly marginPercent: string;
  /** یادداشت داخلی — خصوصی. */
  readonly internalNotes: string;
  /** شناسه تأمین‌کننده — خصوصی. */
  readonly supplierId: string | null;
}

/** آیتم عمومی کاتالوگ (نمای کشف برای مصرف‌کننده). */
export interface PublicCatalogItem {
  readonly brand: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  };
  readonly category: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  };
  readonly family: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  };
  readonly design: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly defaultFineness: number;
    readonly defaultWeightG: string;
  };
  readonly sku: {
    readonly id: string;
    readonly skuCode: string;
  };
  readonly variants: readonly {
    readonly attributeKey: string;
    readonly attributeValue: string;
  }[];
}

/**
 * تبدیل آیتم خصوصی به projection عمومی.
 * فقط فیلدهای مجاز عمومی کپی می‌شوند؛ قیمت خرید، margin و هزینه داخلی هرگز
 * در خروجی ظاهر نمی‌شوند.
 */
export function toPublicProjection(item: PrivateCatalogItem): PublicCatalogItem {
  return {
    brand: {
      id: item.brand.id,
      code: item.brand.code,
      name: item.brand.name,
    },
    category: {
      id: item.category.id,
      code: item.category.code,
      name: item.category.name,
    },
    family: {
      id: item.family.id,
      code: item.family.code,
      name: item.family.name,
    },
    design: {
      id: item.design.id,
      code: item.design.code,
      name: item.design.name,
      defaultFineness: item.design.defaultFineness,
      defaultWeightG: item.design.defaultWeightG,
    },
    sku: {
      id: item.sku.id,
      skuCode: item.sku.skuCode,
    },
    variants: item.variants.map((variant) => ({
      attributeKey: variant.attributeKey,
      attributeValue: variant.attributeValue,
    })),
  };
}

/**
 * تضمین امن بودن projection عمومی.
 * اگر هر یک از فیلدهای خصوصی در آیتم عمومی ظاهر شود، خطا پرتاب می‌کند.
 * برای تست و دفاع در عمق (defense-in-depth) استفاده می‌شود.
 */
export function assertPublicSafe(item: PublicCatalogItem): void {
  const leaked: string[] = [];
  for (const field of PRIVATE_FIELDS) {
    if (field in item) {
      leaked.push(field);
    }
  }
  if (leaked.length > 0) {
    throw new PrivateFieldLeakError(leaked);
  }
}
