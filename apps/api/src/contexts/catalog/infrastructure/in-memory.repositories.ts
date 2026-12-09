/**
 * Catalog context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند. یکتایی skuCode در همین لایه
 * اعمال می‌شود.
 */

import type { Brand } from '../domain/brand.js';
import type { Category } from '../domain/category.js';
import type { Family } from '../domain/family.js';
import type { Design } from '../domain/design.js';
import type { Sku } from '../domain/sku.js';
import type { Variant } from '../domain/variant.js';
import { DuplicateSkuCodeError } from '../domain/errors.js';
import type {
  BrandRepository,
  CategoryRepository,
  DesignRepository,
  FamilyRepository,
  SkuRepository,
  VariantRepository,
} from '../application/ports.js';

/** repository خانواده‌های محصول در حافظه. */
export class InMemoryFamilyRepository implements FamilyRepository {
  private readonly families = new Map<string, Family>();

  async create(family: Family): Promise<Family> {
    this.families.set(family.id, family);
    return family;
  }

  async findById(organizationId: string, id: string): Promise<Family | null> {
    const family = this.families.get(id);
    return family !== undefined && family.organizationId === organizationId ? family : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Family | null> {
    for (const family of this.families.values()) {
      if (family.organizationId === organizationId && family.code === code) {
        return family;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<Family[]> {
    return [...this.families.values()]
      .filter((family) => family.organizationId === organizationId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async listAll(): Promise<Family[]> {
    return [...this.families.values()].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): Family | undefined {
    return this.families.get(id);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.families.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.families.clear();
    for (const item of items as Family[]) {
      this.families.set(item.id, item);
    }
  }
}

/** repository طرح‌ها در حافظه. */
export class InMemoryDesignRepository implements DesignRepository {
  private readonly designs = new Map<string, Design>();

  async create(design: Design): Promise<Design> {
    this.designs.set(design.id, design);
    return design;
  }

  async findById(organizationId: string, id: string): Promise<Design | null> {
    const design = this.designs.get(id);
    return design !== undefined && design.organizationId === organizationId ? design : null;
  }

  async listByOrganization(organizationId: string, familyId?: string): Promise<Design[]> {
    return [...this.designs.values()]
      .filter(
        (design) =>
          design.organizationId === organizationId &&
          (familyId === undefined || design.familyId === familyId),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async listAll(familyId?: string): Promise<Design[]> {
    return [...this.designs.values()]
      .filter((design) => familyId === undefined || design.familyId === familyId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /** فقط تست. */
  get(id: string): Design | undefined {
    return this.designs.get(id);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.designs.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.designs.clear();
    for (const item of items as Design[]) {
      this.designs.set(item.id, item);
    }
  }
}

/** repository واحدهای فروش در حافظه. */
export class InMemorySkuRepository implements SkuRepository {
  private readonly skus = new Map<string, Sku>();

  async create(sku: Sku): Promise<Sku> {
    if ((await this.findBySkuCode(sku.organizationId, sku.skuCode)) !== null) {
      throw new DuplicateSkuCodeError(sku.skuCode);
    }
    this.skus.set(sku.id, sku);
    return sku;
  }

  async findById(organizationId: string, id: string): Promise<Sku | null> {
    const sku = this.skus.get(id);
    return sku !== undefined && sku.organizationId === organizationId ? sku : null;
  }

  async findBySkuCode(organizationId: string, skuCode: string): Promise<Sku | null> {
    for (const sku of this.skus.values()) {
      if (sku.organizationId === organizationId && sku.skuCode === skuCode) {
        return sku;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string, designId?: string): Promise<Sku[]> {
    return [...this.skus.values()]
      .filter(
        (sku) =>
          sku.organizationId === organizationId &&
          (designId === undefined || sku.designId === designId),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async listAll(designId?: string): Promise<Sku[]> {
    return [...this.skus.values()]
      .filter((sku) => designId === undefined || sku.designId === designId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /** فقط تست. */
  get(id: string): Sku | undefined {
    return this.skus.get(id);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.skus.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.skus.clear();
    for (const item of items as Sku[]) {
      this.skus.set(item.id, item);
    }
  }
}


/** repository برندها در حافظه. */
export class InMemoryBrandRepository implements BrandRepository {
  private readonly brands = new Map<string, Brand>();

  async create(brand: Brand): Promise<Brand> {
    this.brands.set(brand.id, brand);
    return brand;
  }

  async findById(organizationId: string, id: string): Promise<Brand | null> {
    const brand = this.brands.get(id);
    return brand !== undefined && brand.organizationId === organizationId ? brand : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Brand | null> {
    for (const brand of this.brands.values()) {
      if (brand.organizationId === organizationId && brand.code === code) {
        return brand;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<Brand[]> {
    return [...this.brands.values()]
      .filter((brand) => brand.organizationId === organizationId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async listAll(): Promise<Brand[]> {
    return [...this.brands.values()].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }

  /** فقط تست. */
  get(id: string): Brand | undefined {
    return this.brands.get(id);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.brands.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.brands.clear();
    for (const item of items as Brand[]) {
      this.brands.set(item.id, item);
    }
  }
}

/** repository دسته‌بندی‌ها در حافظه. */
export class InMemoryCategoryRepository implements CategoryRepository {
  private readonly categories = new Map<string, Category>();

  async create(category: Category): Promise<Category> {
    this.categories.set(category.id, category);
    return category;
  }

  async findById(organizationId: string, id: string): Promise<Category | null> {
    const category = this.categories.get(id);
    return category !== undefined && category.organizationId === organizationId ? category : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Category | null> {
    for (const category of this.categories.values()) {
      if (category.organizationId === organizationId && category.code === code) {
        return category;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string, brandId?: string): Promise<Category[]> {
    return [...this.categories.values()]
      .filter(
        (category) =>
          category.organizationId === organizationId &&
          (brandId === undefined || category.brandId === brandId),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async listAll(brandId?: string): Promise<Category[]> {
    return [...this.categories.values()]
      .filter((category) => brandId === undefined || category.brandId === brandId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /** فقط تست. */
  get(id: string): Category | undefined {
    return this.categories.get(id);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.categories.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.categories.clear();
    for (const item of items as Category[]) {
      this.categories.set(item.id, item);
    }
  }
}

/** repository واریانت‌ها در حافظه. */
export class InMemoryVariantRepository implements VariantRepository {
  private readonly variants = new Map<string, Variant>();

  async add(variant: Variant): Promise<Variant> {
    this.variants.set(variant.id, variant);
    return variant;
  }

  async listBySku(skuId: string): Promise<Variant[]> {
    return [...this.variants.values()].filter((variant) => variant.skuId === skuId);
  }

  /** فقط تست. */
  get(id: string): Variant | undefined {
    return this.variants.get(id);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.variants.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.variants.clear();
    for (const item of items as Variant[]) {
      this.variants.set(item.id, item);
    }
  }
}
