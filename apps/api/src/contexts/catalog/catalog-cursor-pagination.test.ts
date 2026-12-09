/**
 * Catalog context — تست صفحه‌بندی کرسری فهرست‌ها.
 *
 * پوشش: رفتار پیش‌فرض بدون paging (سازگار با قبل)، صفحه اول/بعدی با کرسر،
 * فیلتر familyId/designId همراه paging، و کرسر نامعتبر.
 */

import { describe, it, expect } from 'vitest';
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
import { listFamilies } from './application/list-families.js';
import { listDesigns } from './application/list-designs.js';
import { listSkus } from './application/list-skus.js';
import { addVariantUseCase } from './application/add-variant.js';
import { listVariantsUseCase } from './application/list-variants.js';
import { InvalidCursorError } from '../../common-api/pagination.js';
import type { Clock, IdGenerator } from './application/ports.js';

function tickingClock(): Clock {
  let current = new Date('2026-01-01T00:00:00Z').getTime();
  return {
    now: () => {
      current += 1000;
      return new Date(current);
    },
  };
}

function seqIds(prefix: string): IdGenerator {
  let counter = 0;
  return { generate: () => prefix + '-' + String((counter += 1)).padStart(3, '0') };
}

const ORG = 'org-cursor-1';

describe('cursor pagination over catalog lists', () => {
  it('families: بدون paging همه، با paging صفحه‌به‌صفحه', async () => {
    const familyRepository = new InMemoryFamilyRepository();
    const clock = tickingClock();
    const idGenerator = seqIds('fam');
    for (let index = 1; index <= 5; index += 1) {
      await createFamilyUseCase(
        { familyRepository, idGenerator, clock },
        { organizationId: ORG, code: 'fam-' + index, name: 'خانواده ' + index },
      );
    }

    const all = await listFamilies({ familyRepository }, { organizationId: ORG });
    expect(all.items).toHaveLength(5);
    expect(all.nextCursor).toBeNull();

    const first = await listFamilies(
      { familyRepository },
      { organizationId: ORG, paging: { limit: 2 } },
    );
    expect(first.items.map((item) => item.code)).toEqual(['fam-1', 'fam-2']);
    expect(first.nextCursor).not.toBeNull();

    const second = await listFamilies(
      { familyRepository },
      { organizationId: ORG, paging: { cursor: first.nextCursor as string, limit: 2 } },
    );
    expect(second.items.map((item) => item.code)).toEqual(['fam-3', 'fam-4']);
    expect(second.nextCursor).not.toBeNull();

    const third = await listFamilies(
      { familyRepository },
      { organizationId: ORG, paging: { cursor: second.nextCursor as string, limit: 2 } },
    );
    expect(third.items.map((item) => item.code)).toEqual(['fam-5']);
    expect(third.nextCursor).toBeNull();
  });

  it('designs/skus: فیلتر همراه paging و کرسر نامعتبر', async () => {
    const familyRepository = new InMemoryFamilyRepository();
    const designRepository = new InMemoryDesignRepository();
    const skuRepository = new InMemorySkuRepository();
    const variantRepository = new InMemoryVariantRepository();
    const clock = tickingClock();
    const idGenerator = seqIds('x');
    const family = await createFamilyUseCase(
      { familyRepository, idGenerator, clock },
      { organizationId: ORG, code: 'fam', name: 'خانواده' },
    );
    const design = await createDesignUseCase(
      { designRepository, familyRepository, idGenerator, clock },
      {
        organizationId: ORG,
        familyId: family.id,
        code: 'des-1',
        name: 'طرح',
        defaultFineness: 750,
        defaultWeightG: '5.500000',
      },
    );
    const brandRepository = new InMemoryBrandRepository();
    const categoryRepository = new InMemoryCategoryRepository();
    const brand = await createBrandUseCase(
      { brandRepository, idGenerator, clock },
      { organizationId: ORG, code: 'brand-1', name: 'برند' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository, brandRepository, idGenerator, clock },
      { organizationId: ORG, brandId: brand.id, code: 'cat-1', name: 'دسته' },
    );
    const sku = await createSkuUseCase(
      { skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, designId: design.id, categoryId: category.id, skuCode: 'sku-1' },
    );
    await addVariantUseCase(
      { variantRepository, skuRepository, idGenerator, clock },
      { organizationId: ORG, skuId: sku.id, attributeKey: 'size', attributeValue: 'm' },
    );

    const designs = await listDesigns(
      { designRepository, familyRepository },
      { organizationId: ORG, familyId: family.id, paging: { limit: 10 } },
    );
    expect(designs.items).toHaveLength(1);
    expect(designs.nextCursor).toBeNull();

    const skus = await listSkus(
      { skuRepository, designRepository },
      { organizationId: ORG, designId: design.id, paging: { limit: 10 } },
    );
    expect(skus.items).toHaveLength(1);

    const variants = await listVariantsUseCase(
      { variantRepository, skuRepository },
      { organizationId: ORG, skuId: sku.id },
    );
    expect(variants.items).toHaveLength(1);
    expect(variants.nextCursor).toBeNull();

    await expect(
      listFamilies({ familyRepository }, { organizationId: ORG, paging: { cursor: 'bad!!' } }),
    ).rejects.toThrow(InvalidCursorError);
  });
});
