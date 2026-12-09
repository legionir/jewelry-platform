/** DR restore drill — snapshot catalog repos, wipe, restore, verify. */
import { describe, expect, it } from 'vitest';
import {
  InMemoryBrandRepository,
  InMemoryCategoryRepository,
  InMemoryDesignRepository,
  InMemoryFamilyRepository,
  InMemorySkuRepository,
  InMemoryVariantRepository,
} from './contexts/catalog/infrastructure/in-memory.repositories.js';
import { createBrandUseCase } from './contexts/catalog/application/create-brand.js';
import { createCategoryUseCase } from './contexts/catalog/application/create-category.js';
import { createFamilyUseCase } from './contexts/catalog/application/create-family.js';
import { createDesignUseCase } from './contexts/catalog/application/create-design.js';
import { createSkuUseCase } from './contexts/catalog/application/create-sku.js';
import { addVariantUseCase } from './contexts/catalog/application/add-variant.js';
import { getPrivateCatalog } from './contexts/catalog/application/get-private-catalog.js';
import { createSnapshotSource } from './contexts/ops/application/snapshot-sources.js';
import { createSnapshot } from './contexts/ops/domain/backup.js';

const ORG = 'org-dr-drill';

function fixtures() {
  let n = 0;
  return {
    clock: { now: () => new Date('2026-01-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'dr-' + (++n) },
  };
}

describe('dr restore drill', () => {
  it('backup file round-trip restores the full private catalog', async () => {
    const fx = fixtures();
    const brands = new InMemoryBrandRepository();
    const categories = new InMemoryCategoryRepository();
    const families = new InMemoryFamilyRepository();
    const designs = new InMemoryDesignRepository();
    const skus = new InMemorySkuRepository();
    const variants = new InMemoryVariantRepository();
    const brand = await createBrandUseCase(
      { brandRepository: brands, idGenerator: fx.idGenerator, clock: fx.clock },
      { organizationId: ORG, code: 'dr-brand', name: 'drill brand' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository: categories, brandRepository: brands, idGenerator: fx.idGenerator, clock: fx.clock },
      { organizationId: ORG, brandId: brand.id, code: 'dr-cat', name: 'drill category' },
    );
    const family = await createFamilyUseCase(
      { familyRepository: families, idGenerator: fx.idGenerator, clock: fx.clock },
      { organizationId: ORG, code: 'dr-gold', name: 'drill' },
    );
    const design = await createDesignUseCase(
      { designRepository: designs, familyRepository: families, idGenerator: fx.idGenerator, clock: fx.clock },
      { organizationId: ORG, familyId: family.id, code: 'dr-ring', name: 'drill ring', defaultFineness: 750, defaultWeightG: '5.500000' },
    );
    const sku = await createSkuUseCase(
      { skuRepository: skus, designRepository: designs, categoryRepository: categories, idGenerator: fx.idGenerator, clock: fx.clock },
      { organizationId: ORG, designId: design.id, categoryId: category.id, skuCode: 'DR-1' },
    );
    await addVariantUseCase(
      { variantRepository: variants, skuRepository: skus, idGenerator: fx.idGenerator, clock: fx.clock },
      { organizationId: ORG, skuId: sku.id, attributeKey: 'size', attributeValue: '18' },
    );

    const sources = [
      createSnapshotSource('catalog.brands', brands),
      createSnapshotSource('catalog.categories', categories),
      createSnapshotSource('catalog.families', families),
      createSnapshotSource('catalog.designs', designs),
      createSnapshotSource('catalog.skus', skus),
      createSnapshotSource('catalog.variants', variants),
    ];
    expect(sources.map((s) => s.size())).toEqual([1, 1, 1, 1, 1, 1]);
    const data: Record<string, unknown> = {};
    for (const s of sources) data[s.name] = s.serialize();
    const backup = createSnapshot({ id: 'snap-dr-1', organizationId: ORG, description: 'drill backup', data, now: new Date() });
    const fileBytes = JSON.stringify(backup);
    expect(fileBytes.length).toBeGreaterThan(100);

    const restored = JSON.parse(fileBytes) as { data: Record<string, unknown> };
    const freshBrands = new InMemoryBrandRepository();
    const freshCategories = new InMemoryCategoryRepository();
    const freshFamilies = new InMemoryFamilyRepository();
    const freshDesigns = new InMemoryDesignRepository();
    const freshSkus = new InMemorySkuRepository();
    const freshVariants = new InMemoryVariantRepository();
    const fresh = [
      createSnapshotSource('catalog.brands', freshBrands),
      createSnapshotSource('catalog.categories', freshCategories),
      createSnapshotSource('catalog.families', freshFamilies),
      createSnapshotSource('catalog.designs', freshDesigns),
      createSnapshotSource('catalog.skus', freshSkus),
      createSnapshotSource('catalog.variants', freshVariants),
    ];
    for (const s of fresh) s.restore((restored.data[s.name] ?? []) as unknown[]);
    const catalog = await getPrivateCatalog(
      { brandRepository: freshBrands, categoryRepository: freshCategories, familyRepository: freshFamilies, designRepository: freshDesigns, skuRepository: freshSkus, variantRepository: freshVariants },
      { organizationId: ORG },
    );
    expect(catalog.items).toHaveLength(1);
    expect(catalog.items[0].family.code).toBe('dr-gold');
    expect(catalog.items[0].sku.skuCode).toBe('DR-1');
    expect(catalog.items[0].variants).toEqual([{ attributeKey: 'size', attributeValue: '18' }]);
  });

  it('snapshot source refuses repositories without the protocol', () => {
    expect(() => createSnapshotSource('catalog.bogus', { nope: true })).toThrowError('snapshot/restore');
  });
});
