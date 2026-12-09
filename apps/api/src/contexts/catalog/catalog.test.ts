/**
 * Catalog context — تست‌های واحد با repositoryهای in-memory.
 *
 * پوشش: ایجاد family/design/sku/variant، خطای skuCode تکراری، خطای وزن/عیار
 * نامعتبر، و تضمین private/public projection (قیمت خرید/margin/هزینه داخلی
 * هرگز در projection عمومی ظاهر نمی‌شوند).
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  InMemoryBrandRepository,
  InMemoryCategoryRepository,
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
  InMemoryVariantRepository,
} from './infrastructure/in-memory.repositories.js';
import { createBrandUseCase } from './application/create-brand.js';
import { createCategoryUseCase } from './application/create-category.js';
import { createFamilyUseCase } from './application/create-family.js';
import { createDesignUseCase } from './application/create-design.js';
import { createSkuUseCase } from './application/create-sku.js';
import { addVariantUseCase } from './application/add-variant.js';
import { getPublicCatalog } from './application/get-public-catalog.js';
import { getPrivateCatalog } from './application/get-private-catalog.js';
import { createDesign, normalizeWeightG } from './domain/design.js';
import { toPublicProjection, assertPublicSafe } from './domain/projection.js';
import type { PrivateCatalogItem } from './domain/projection.js';
import {
  BrandNotFoundError,
  CategoryNotFoundError,
  CategoryRequiredError,
  DuplicateSkuCodeError,
  InvalidWeightError,
  InvalidFinenessError,
  PrivateFieldLeakError,
} from './domain/errors.js';
import type { Clock, IdGenerator } from './application/ports.js';

/** ساعت قطعی برای تست. */
function fixedClock(): Clock {
  const start = new Date('2026-01-01T00:00:00Z');
  return { now: () => new Date(start) };
}

/** تولیدکننده شناسه ترتیبی برای تست. */
function seqIdGenerator(prefix = 'cat-'): IdGenerator {
  let counter = 0;
  return { generate: () => `${prefix}${(counter += 1)}` };
}

const ORG = 'org-1';

let brandRepository: InMemoryBrandRepository;
let categoryRepository: InMemoryCategoryRepository;
let familyRepository: InMemoryFamilyRepository;
let designRepository: InMemoryDesignRepository;
let skuRepository: InMemorySkuRepository;
let variantRepository: InMemoryVariantRepository;
let idGenerator: IdGenerator;
let clock: Clock;

beforeEach(() => {
  brandRepository = new InMemoryBrandRepository();
  categoryRepository = new InMemoryCategoryRepository();
  familyRepository = new InMemoryFamilyRepository();
  designRepository = new InMemoryDesignRepository();
  skuRepository = new InMemorySkuRepository();
  variantRepository = new InMemoryVariantRepository();
  idGenerator = seqIdGenerator();
  clock = fixedClock();
});

async function seedBrandAndCategory(): Promise<{ brandId: string; categoryId: string }> {
  const brand = await createBrandUseCase(
    { brandRepository, idGenerator, clock },
    { organizationId: ORG, code: 'tabriz-gold', name: 'طلای تبریز' },
  );
  const category = await createCategoryUseCase(
    { categoryRepository, brandRepository, idGenerator, clock },
    { organizationId: ORG, brandId: brand.id, code: 'rings', name: 'انگشتر' },
  );
  return { brandId: brand.id, categoryId: category.id };
}

async function seedFamilyAndDesign(): Promise<{ familyId: string; designId: string; categoryId: string }> {
  const { categoryId } = await seedBrandAndCategory();
  const family = await createFamilyUseCase(
    { familyRepository, idGenerator, clock },
    { organizationId: ORG, code: 'gold-ring', name: 'انگشتر طلا' },
  );
  const design = await createDesignUseCase(
    { designRepository, familyRepository, idGenerator, clock },
    {
      organizationId: ORG,
      familyId: family.id,
      code: 'ring-123',
      name: 'انگشتر طرح ۱۲۳',
      defaultFineness: 750,
      defaultWeightG: '5.500000',
    },
  );
  return { familyId: family.id, designId: design.id, categoryId };
}

describe('catalog — ایجاد موجودیت‌ها', () => {
  it('برند و دسته‌بندی را ایجاد می‌کند و SKU به آن وصل می‌شود', async () => {
    const { categoryId } = await seedBrandAndCategory();
    expect(categoryId.length).toBeGreaterThan(0);
    const missingBrand = await createCategoryUseCase(
      { categoryRepository, brandRepository, idGenerator, clock },
      { organizationId: ORG, brandId: 'no-such-brand', code: 'x', name: 'دسته‌بندی نامعتبر' },
    ).then(
      () => null,
      (err: unknown) => err,
    );
    expect(missingBrand).toBeInstanceOf(BrandNotFoundError);
  });

  it('SKU بدون دسته‌بندی یا با دسته‌بندی ناموجود خطا می‌دهد', async () => {
    const { designId } = await seedFamilyAndDesign();
    await expect(
      createSkuUseCase(
        { skuRepository, designRepository, categoryRepository, idGenerator, clock },
        { organizationId: ORG, designId, categoryId: '   ', skuCode: 'RING-123-18' },
      ),
    ).rejects.toThrow(CategoryRequiredError);
    await expect(
      createSkuUseCase(
        { skuRepository, designRepository, categoryRepository, idGenerator, clock },
        { organizationId: ORG, designId, categoryId: 'no-such-category', skuCode: 'RING-123-18' },
      ),
    ).rejects.toThrow(CategoryNotFoundError);
  });

  it('خانواده، طرح، SKU و واریانت را ایجاد می‌کند', async () => {
    const { designId, categoryId } = await seedFamilyAndDesign();
    const sku = await createSkuUseCase(
      { skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, designId, categoryId, skuCode: 'RING-123-18' },
    );
    expect(sku.skuCode).toBe('RING-123-18');
    expect(sku.barcode).toBeNull();

    const variant = await addVariantUseCase(
      { variantRepository, skuRepository, idGenerator, clock },
      {
        organizationId: ORG,
        skuId: sku.id,
        attributeKey: 'size',
        attributeValue: '18',
      },
    );
    expect(variant.attributeKey).toBe('size');
    expect(variant.attributeValue).toBe('18');
  });

  it('کد SKU تکراری خطا می‌دهد', async () => {
    const { designId, categoryId } = await seedFamilyAndDesign();
    await createSkuUseCase(
      { skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, designId, categoryId, skuCode: 'RING-123-18' },
    );
    await expect(
      createSkuUseCase(
        { skuRepository, designRepository, categoryRepository, idGenerator, clock },
        { organizationId: ORG, designId, categoryId, skuCode: 'RING-123-18' },
      ),
    ).rejects.toThrow(DuplicateSkuCodeError);
  });

  it('وزن منفی خطا می‌دهد', () => {
    expect(() => createDesign({
      id: 'd1',
      organizationId: ORG,
      familyId: 'f1',
      code: 'ring-bad',
      name: 'طرح نامعتبر',
      defaultWeightG: '-1',
    })).toThrow(InvalidWeightError);
  });

  it('عیار خارج از بازه 1..1000 خطا می‌دهد', () => {
    expect(() => createDesign({
      id: 'd2',
      organizationId: ORG,
      familyId: 'f1',
      code: 'ring-bad2',
      name: 'طرح نامعتبر ۲',
      defaultFineness: 1001,
    })).toThrow(InvalidFinenessError);
  });

  it('وزن به‌صورت string نرمال‌سازی می‌شود (هرگز float)', () => {
    expect(normalizeWeightG('5.500000')).toBe('5.5');
    expect(normalizeWeightG('5.000000')).toBe('5');
  });
});

describe('catalog — private/public projection', () => {
  it('toPublicProjection قیمت خرید/margin/هزینه داخلی را حذف می‌کند', () => {
    const privateItem: PrivateCatalogItem = {
      brand: {
        id: 'b1',
        organizationId: ORG,
        code: 'tabriz-gold',
        name: 'طلای تبریز',
        description: '',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
      category: {
        id: 'c1',
        organizationId: ORG,
        brandId: 'b1',
        code: 'rings',
        name: 'انگشتر',
        description: '',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
      family: {
        id: 'f1',
        organizationId: ORG,
        code: 'gold-ring',
        name: 'انگشتر طلا',
        description: '',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
      design: {
        id: 'd1',
        organizationId: ORG,
        familyId: 'f1',
        code: 'ring-123',
        name: 'انگشتر طرح ۱۲۳',
        description: '',
        defaultFineness: 750,
        defaultWeightG: '5.5',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
      sku: {
        id: 's1',
        organizationId: ORG,
        designId: 'd1',
        categoryId: 'c1',
        skuCode: 'RING-123-18',
        barcode: null,
        description: '',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
      variants: [
        { id: 'v1', skuId: 's1', attributeKey: 'size', attributeValue: '18', createdAt: new Date() },
      ],
      purchasePriceRial: '99000000',
      costBreakdown: { labor: '5000000' },
      marginPercent: '12.5',
      internalNotes: 'یادداشت داخلی محرمانه',
      supplierId: 'sup-1',
    };

    const publicItem = toPublicProjection(privateItem);
    expect(() => assertPublicSafe(publicItem)).not.toThrow();
    expect(publicItem).not.toHaveProperty('purchasePriceRial');
    expect(publicItem).not.toHaveProperty('marginPercent');
    expect(publicItem).not.toHaveProperty('costBreakdown');
    expect(publicItem).not.toHaveProperty('internalNotes');
    expect(publicItem).not.toHaveProperty('supplierId');
    expect(JSON.stringify(publicItem)).not.toContain('99000000');
    expect(JSON.stringify(publicItem)).not.toContain('12.5');
    expect(JSON.stringify(publicItem)).not.toContain('محرمانه');
  });

  it('assertPublicSafe فیلد خصوصی نشت‌یافته را خطا می‌دهد', () => {
    const leaked = {
      family: { id: 'f1', code: 'c', name: 'n' },
      design: { id: 'd1', code: 'c', name: 'n', defaultFineness: 750, defaultWeightG: '1' },
      sku: { id: 's1', skuCode: 'X' },
      variants: [],
      purchasePriceRial: '99000000',
    } as unknown as Parameters<typeof assertPublicSafe>[0];
    expect(() => assertPublicSafe(leaked)).toThrow(PrivateFieldLeakError);
  });

  it('get-public-catalog فقط آیتم‌های عمومی و بدون فیلد خصوصی برمی‌گرداند', async () => {
    const { designId, categoryId } = await seedFamilyAndDesign();
    const sku = await createSkuUseCase(
      { skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, designId, categoryId, skuCode: 'RING-123-18' },
    );
    await addVariantUseCase(
      { variantRepository, skuRepository, idGenerator, clock },
      { organizationId: ORG, skuId: sku.id, attributeKey: 'size', attributeValue: '18' },
    );

    const deps = {
      brandRepository,
      categoryRepository,
      familyRepository,
      designRepository,
      skuRepository,
      variantRepository,
    };
    const result = await getPublicCatalog(deps, {});
    expect(result.items).toHaveLength(1);
    for (const item of result.items) {
      expect(() => assertPublicSafe(item)).not.toThrow();
      expect(item).not.toHaveProperty('purchasePriceRial');
      expect(item).not.toHaveProperty('marginPercent');
      expect(item).not.toHaveProperty('costBreakdown');
      expect(item.sku).not.toHaveProperty('barcode');
    }
  });

  it('get-private-catalog نمای کامل داخلی را برمی‌گرداند', async () => {
    const { designId, categoryId } = await seedFamilyAndDesign();
    await createSkuUseCase(
      { skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, designId, categoryId, skuCode: 'RING-123-18' },
    );
    const result = await getPrivateCatalog(
      { brandRepository, categoryRepository, familyRepository, designRepository, skuRepository, variantRepository },
      { organizationId: ORG },
    );
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toHaveProperty('purchasePriceRial');
    expect(result.items[0]).toHaveProperty('marginPercent');
  });
});
