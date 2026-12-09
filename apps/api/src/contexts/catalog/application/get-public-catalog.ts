/**
 * Catalog context — use case «کشف عمومی کاتالوگ».
 *
 * این use case فقط projection عمومی برمی‌گرداند و هیچ فیلد خصوصی (قیمت خرید،
 * margin، هزینه داخلی) در خروجی ندارد. برای مصرف‌کننده بدون احراز هویت سازمان
 * در دسترس است.
 *
 * جستجو/فیلتر/صفحه‌بندی روی همان projection عمومی انجام می‌شود؛ بنابراین هیچ
 * فیلد خصوصی حتی به‌صورت موقت خوانده یا مقایسه نمی‌شود.
 */

import { assertPublicSafe, toPublicProjection } from '../domain/projection.js';
import type { PrivateCatalogItem, PublicCatalogItem } from '../domain/projection.js';
import type { BrandRepository, CategoryRepository, DesignRepository, FamilyRepository, SkuRepository, VariantRepository } from './ports.js';

/** سقف پیش‌فرض تعداد آیتم در هر صفحه. */
export const DEFAULT_PUBLIC_CATALOG_LIMIT = 20;

/** حداکثر تعداد مجاز آیتم در هر صفحه (جلوگیری از پاسخ‌های سنگین). */
export const MAX_PUBLIC_CATALOG_LIMIT = 100;

/** وابستگی‌های use case کشف عمومی کاتالوگ. */
export interface GetPublicCatalogDeps {
  brandRepository: BrandRepository;
  categoryRepository: CategoryRepository;
  familyRepository: FamilyRepository;
  designRepository: DesignRepository;
  skuRepository: SkuRepository;
  variantRepository: VariantRepository;
}

/** ورودی use case. */
export interface GetPublicCatalogInput {
  /** در صورت داده شدن، فقط آیتم‌های این خانواده برگردانده می‌شود. */
  familyId?: string;
  /** عبارت جستجو روی فیلدهای عمومی (کد/نام خانواده، طرح، SKU و واریانت‌ها). */
  q?: string;
  /** حداکثر تعداد آیتم در پاسخ. */
  limit?: number;
  /** تعداد آیتم‌های رد‌شده از ابتدا. */
  offset?: number;
}

/** خروجی use case (فقط فیلدهای عمومی). */
export interface GetPublicCatalogOutput {
  items: PublicCatalogItem[];
  /** تعداد کل آیتم‌های منطبق پیش از صفحه‌بندی. */
  total: number;
  limit: number;
  offset: number;
}

/**
 * نرمال‌سازی عبارت جستجو.
 * فاصله‌های ابتدا/انتها حذف و به حروف کوچک تبدیل می‌شود تا جستجو
 * نسبت به حروف بزرگ/کوچک حساس نباشد.
 */
export function normalizeSearchTerm(raw: string | undefined): string {
  if (raw === undefined) return '';
  return raw.trim().toLowerCase();
}

/**
 * تطبیق یک آیتم عمومی با عبارت جستجو.
 * فقط فیلدهای عمومی بررسی می‌شوند؛ عبارت خالی همه آیتم‌ها را می‌پذیرد.
 */
export function matchesSearchTerm(item: PublicCatalogItem, term: string): boolean {
  if (term.length === 0) return true;
  const haystack = [
    item.brand.code,
    item.brand.name,
    item.category.code,
    item.category.name,
    item.family.code,
    item.family.name,
    item.design.code,
    item.design.name,
    item.sku.skuCode,
    ...item.variants.map((variant) => `${variant.attributeKey} ${variant.attributeValue}`),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(term);
}

/**
 * تعیین limit معتبر.
 * مقدار نامعتبر/غیرعددی/کمتر از ۱ به پیش‌فرض برمی‌گردد و مقدار بزرگ‌تر از سقف
 * به سقف محدود می‌شود.
 */
export function resolveLimit(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw < 1) {
    return DEFAULT_PUBLIC_CATALOG_LIMIT;
  }
  return Math.min(Math.floor(raw), MAX_PUBLIC_CATALOG_LIMIT);
}

/** تعیین offset معتبر (نامعتبر یا منفی به صفر برمی‌گردد). */
export function resolveOffset(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

/**
 * اجرای use case کشف عمومی کاتالوگ.
 * فقط خانواده‌ها/طرح‌ها/SKUهای فعال و عمومی در projection ظاهر می‌شوند.
 */
export async function getPublicCatalog(
  deps: GetPublicCatalogDeps,
  input: GetPublicCatalogInput,
): Promise<GetPublicCatalogOutput> {
  const brands = await deps.brandRepository.listAll();
  const categories = await deps.categoryRepository.listAll();
  const families = await deps.familyRepository.listAll();
  const designs = await deps.designRepository.listAll(input.familyId);
  const skus = await deps.skuRepository.listAll();
  const items: PublicCatalogItem[] = [];

  for (const sku of skus) {
    if (!sku.isActive) continue;
    const design = designs.find((candidate) => candidate.id === sku.designId);
    if (design === undefined || !design.isActive) continue;
    const family = families.find((candidate) => candidate.id === design.familyId);
    if (family === undefined || !family.isActive) continue;

    const category = categories.find((candidate) => candidate.id === sku.categoryId);
    if (category === undefined || !category.isActive) continue;
    const brand = brands.find((candidate) => candidate.id === category.brandId);
    if (brand === undefined || !brand.isActive) continue;

    const variants = await deps.variantRepository.listBySku(sku.id);
    const privateItem: PrivateCatalogItem = {
      brand,
      category,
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

  const term = normalizeSearchTerm(input.q);
  const filtered = items.filter((item) => matchesSearchTerm(item, term));
  const limit = resolveLimit(input.limit);
  const offset = resolveOffset(input.offset);

  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
  };
}
