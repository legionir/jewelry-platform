/**
 * Catalog context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { Brand } from '../domain/brand.js';
import type { Category } from '../domain/category.js';
import type { Family } from '../domain/family.js';
import type { Design } from '../domain/design.js';
import type { Sku } from '../domain/sku.js';
import type { Variant } from '../domain/variant.js';

/** پورت دسترسی به برندها. */
export interface BrandRepository {
  create(brand: Brand): Promise<Brand>;
  findById(organizationId: string, id: string): Promise<Brand | null>;
  findByCode(organizationId: string, code: string): Promise<Brand | null>;
  listByOrganization(organizationId: string): Promise<Brand[]>;
  /** فهرست همه برندهای عمومی (برای کشف عمومی بدون سازمان). */
  listAll(): Promise<Brand[]>;
}

/** پورت دسترسی به دسته‌بندی‌ها. */
export interface CategoryRepository {
  create(category: Category): Promise<Category>;
  findById(organizationId: string, id: string): Promise<Category | null>;
  findByCode(organizationId: string, code: string): Promise<Category | null>;
  listByOrganization(organizationId: string, brandId?: string): Promise<Category[]>;
  /** فهرست همه دسته‌بندی‌های عمومی (برای کشف عمومی). */
  listAll(brandId?: string): Promise<Category[]>;
}

/** پورت دسترسی به خانواده‌های محصول. */
export interface FamilyRepository {
  create(family: Family): Promise<Family>;
  findById(organizationId: string, id: string): Promise<Family | null>;
  findByCode(organizationId: string, code: string): Promise<Family | null>;
  listByOrganization(organizationId: string): Promise<Family[]>;
  /** فهرست همه خانواده‌های عمومی (برای کشف عمومی بدون سازمان). */
  listAll(): Promise<Family[]>;
}

/** پورت دسترسی به طرح‌ها. */
export interface DesignRepository {
  create(design: Design): Promise<Design>;
  findById(organizationId: string, id: string): Promise<Design | null>;
  listByOrganization(organizationId: string, familyId?: string): Promise<Design[]>;
  /** فهرست همه طرح‌های عمومی (برای کشف عمومی). */
  listAll(familyId?: string): Promise<Design[]>;
}

/** پورت دسترسی به واحدهای فروش. */
export interface SkuRepository {
  create(sku: Sku): Promise<Sku>;
  findById(organizationId: string, id: string): Promise<Sku | null>;
  findBySkuCode(organizationId: string, skuCode: string): Promise<Sku | null>;
  listByOrganization(organizationId: string, designId?: string): Promise<Sku[]>;
  /** فهرست همه واحدهای فروش عمومی (برای کشف عمومی). */
  listAll(designId?: string): Promise<Sku[]>;
}

/** پورت دسترسی به واریانت‌ها. */
export interface VariantRepository {
  add(variant: Variant): Promise<Variant>;
  listBySku(skuId: string): Promise<Variant[]>;
}

/** تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** پیاده‌سازی پیش‌فرض زمان واقعی. */
export const systemClock: Clock = { now: () => new Date() };

/** پیاده‌سازی پیش‌فرض تولید شناسه با crypto.randomUUID. */
export const uuidGenerator: IdGenerator = {
  generate: () => crypto.randomUUID(),
};
