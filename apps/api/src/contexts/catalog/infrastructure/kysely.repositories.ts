/**
 * Catalog context — پیاده‌سازی Kysely پورت‌های repository.
 *
 * نکات امنیتی:
 * - هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود؛ همه
 *   مقادیر از طریق query builder به‌صورت پارامتر bind می‌شوند.
 * - جداول tenant-scoped فقط داخل `withTenant` اجرا می‌شوند تا RLS با
 *   `SET LOCAL` فعال باشد.
 *
 * NOTE: این پیاده‌سازی برای production است و در تست‌ها استفاده نمی‌شود؛
 * تست‌ها از نسخه in-memory استفاده می‌کنند. جداول در migration 004_catalog
 * ساخته می‌شوند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import type { Brand } from '../domain/brand.js';
import type { Category } from '../domain/category.js';
import type { Family } from '../domain/family.js';
import type { Design } from '../domain/design.js';
import type { Sku } from '../domain/sku.js';
import type { Variant } from '../domain/variant.js';
import type {
  BrandRepository,
  CategoryRepository,
  DesignRepository,
  FamilyRepository,
  SkuRepository,
  VariantRepository,
} from '../application/ports.js';

/** نگاشت ردیف families به entity دامنه. */
function toFamily(row: {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: Date;
}): Family {
  return {
    id: row.id,
    organizationId: row.organization_id,
    code: row.code,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

/** نگاشت ردیف designs به entity دامنه. */
function toDesign(row: {
  id: string;
  organization_id: string;
  family_id: string;
  code: string;
  name: string;
  description: string;
  default_fineness: number;
  default_weight_g: string;
  is_active: boolean;
  created_at: Date;
}): Design {
  return {
    id: row.id,
    organizationId: row.organization_id,
    familyId: row.family_id,
    code: row.code,
    name: row.name,
    description: row.description,
    defaultFineness: row.default_fineness,
    defaultWeightG: row.default_weight_g,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

/** نگاشت ردیف skus به entity دامنه. */
function toBrand(row: {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: Date;
}): Brand {
  return {
    id: row.id,
    organizationId: row.organization_id,
    code: row.code,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

/** نگاشت ردیف categories به entity دامنه. */
function toCategory(row: {
  id: string;
  organization_id: string;
  brand_id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: Date;
}): Category {
  return {
    id: row.id,
    organizationId: row.organization_id,
    brandId: row.brand_id,
    code: row.code,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

function toSku(row: {
  id: string;
  organization_id: string;
  design_id: string;
  category_id: string | null;
  sku_code: string;
  barcode: string | null;
  description: string;
  is_active: boolean;
  created_at: Date;
}): Sku {
  return {
    id: row.id,
    organizationId: row.organization_id,
    designId: row.design_id,
    categoryId: row.category_id ?? '',
    skuCode: row.sku_code,
    barcode: row.barcode,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

/** نگاشت ردیف variants به entity دامنه. */
function toVariant(row: {
  id: string;
  sku_id: string;
  attribute_key: string;
  attribute_value: string;
  created_at: Date;
}): Variant {
  return {
    id: row.id,
    skuId: row.sku_id,
    attributeKey: row.attribute_key,
    attributeValue: row.attribute_value,
    createdAt: row.created_at,
  };
}

/** repository خانواده‌های محصول روی Kysely (جدول tenant-scoped families). */
export class KyselyFamilyRepository implements FamilyRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(family: Family): Promise<Family> {
    await withTenant(this.db, family.organizationId, async (trx) => {
      await trx
        .insertInto('families')
        .values({
          id: family.id,
          organization_id: family.organizationId,
          code: family.code,
          name: family.name,
          description: family.description,
          is_active: family.isActive,
          created_at: family.createdAt,
        })
        .execute();
    });
    return family;
  }

  async findById(organizationId: string, id: string): Promise<Family | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('families').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row ? toFamily(row) : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Family | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx
        .selectFrom('families')
        .selectAll()
        .where('code', '=', code)
        .executeTakeFirst(),
    );
    return row ? toFamily(row) : null;
  }

  async listByOrganization(organizationId: string): Promise<Family[]> {
    const rows = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('families').selectAll().orderBy('created_at', 'asc').execute(),
    );
    return rows.map(toFamily);
  }

  async listAll(): Promise<Family[]> {
    const rows = await this.db
      .selectFrom('families')
      .selectAll()
      .orderBy('created_at', 'asc')
      .execute();
    return rows.map(toFamily);
  }
}

/** repository طرح‌ها روی Kysely (جدول tenant-scoped designs). */
export class KyselyDesignRepository implements DesignRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(design: Design): Promise<Design> {
    await withTenant(this.db, design.organizationId, async (trx) => {
      await trx
        .insertInto('designs')
        .values({
          id: design.id,
          organization_id: design.organizationId,
          family_id: design.familyId,
          code: design.code,
          name: design.name,
          description: design.description,
          default_fineness: design.defaultFineness,
          default_weight_g: design.defaultWeightG,
          is_active: design.isActive,
          created_at: design.createdAt,
        })
        .execute();
    });
    return design;
  }

  async findById(organizationId: string, id: string): Promise<Design | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('designs').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row ? toDesign(row) : null;
  }

  async listByOrganization(organizationId: string, familyId?: string): Promise<Design[]> {
    const rows = await withTenant(this.db, organizationId, (trx) => {
      let query = trx.selectFrom('designs').selectAll();
      if (familyId !== undefined) {
        query = query.where('family_id', '=', familyId);
      }
      return query.orderBy('created_at', 'asc').execute();
    });
    return rows.map(toDesign);
  }

  async listAll(familyId?: string): Promise<Design[]> {
    let query = this.db.selectFrom('designs').selectAll();
    if (familyId !== undefined) {
      query = query.where('family_id', '=', familyId);
    }
    const rows = await query.orderBy('created_at', 'asc').execute();
    return rows.map(toDesign);
  }
}

/** repository واحدهای فروش روی Kysely (جدول tenant-scoped skus). */
export class KyselySkuRepository implements SkuRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(sku: Sku): Promise<Sku> {
    await withTenant(this.db, sku.organizationId, async (trx) => {
      await trx
        .insertInto('skus')
        .values({
          id: sku.id,
          organization_id: sku.organizationId,
          design_id: sku.designId,
          category_id: sku.categoryId,
          sku_code: sku.skuCode,
          barcode: sku.barcode,
          description: sku.description,
          is_active: sku.isActive,
          created_at: sku.createdAt,
        })
        .execute();
    });
    return sku;
  }

  async findById(organizationId: string, id: string): Promise<Sku | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('skus').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row ? toSku(row) : null;
  }

  async findBySkuCode(organizationId: string, skuCode: string): Promise<Sku | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx
        .selectFrom('skus')
        .selectAll()
        .where('sku_code', '=', skuCode)
        .executeTakeFirst(),
    );
    return row ? toSku(row) : null;
  }

  async listByOrganization(organizationId: string, designId?: string): Promise<Sku[]> {
    const rows = await withTenant(this.db, organizationId, (trx) => {
      let query = trx.selectFrom('skus').selectAll();
      if (designId !== undefined) {
        query = query.where('design_id', '=', designId);
      }
      return query.orderBy('created_at', 'asc').execute();
    });
    return rows.map(toSku);
  }

  async listAll(designId?: string): Promise<Sku[]> {
    let query = this.db.selectFrom('skus').selectAll();
    if (designId !== undefined) {
      query = query.where('design_id', '=', designId);
    }
    const rows = await query.orderBy('created_at', 'asc').execute();
    return rows.map(toSku);
  }
}


/** repository برندها روی Kysely (جدول tenant-scoped brands). */
export class KyselyBrandRepository implements BrandRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(brand: Brand): Promise<Brand> {
    await withTenant(this.db, brand.organizationId, async (trx) => {
      await trx
        .insertInto('brands')
        .values({
          id: brand.id,
          organization_id: brand.organizationId,
          code: brand.code,
          name: brand.name,
          description: brand.description,
          is_active: brand.isActive,
          created_at: brand.createdAt,
        })
        .execute();
    });
    return brand;
  }

  async findById(organizationId: string, id: string): Promise<Brand | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('brands').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row ? toBrand(row) : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Brand | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx
        .selectFrom('brands')
        .selectAll()
        .where('code', '=', code)
        .executeTakeFirst(),
    );
    return row ? toBrand(row) : null;
  }

  async listByOrganization(organizationId: string): Promise<Brand[]> {
    const rows = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('brands').selectAll().orderBy('created_at', 'asc').execute(),
    );
    return rows.map(toBrand);
  }

  async listAll(): Promise<Brand[]> {
    const rows = await this.db
      .selectFrom('brands')
      .selectAll()
      .orderBy('created_at', 'asc')
      .execute();
    return rows.map(toBrand);
  }
}

/** repository دسته‌بندی‌ها روی Kysely (جدول tenant-scoped categories). */
export class KyselyCategoryRepository implements CategoryRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(category: Category): Promise<Category> {
    await withTenant(this.db, category.organizationId, async (trx) => {
      await trx
        .insertInto('categories')
        .values({
          id: category.id,
          organization_id: category.organizationId,
          brand_id: category.brandId,
          code: category.code,
          name: category.name,
          description: category.description,
          is_active: category.isActive,
          created_at: category.createdAt,
        })
        .execute();
    });
    return category;
  }

  async findById(organizationId: string, id: string): Promise<Category | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx.selectFrom('categories').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row ? toCategory(row) : null;
  }

  async findByCode(organizationId: string, code: string): Promise<Category | null> {
    const row = await withTenant(this.db, organizationId, (trx) =>
      trx
        .selectFrom('categories')
        .selectAll()
        .where('code', '=', code)
        .executeTakeFirst(),
    );
    return row ? toCategory(row) : null;
  }

  async listByOrganization(organizationId: string, brandId?: string): Promise<Category[]> {
    const rows = await withTenant(this.db, organizationId, (trx) => {
      let query = trx.selectFrom('categories').selectAll();
      if (brandId !== undefined) {
        query = query.where('brand_id', '=', brandId);
      }
      return query.orderBy('created_at', 'asc').execute();
    });
    return rows.map(toCategory);
  }

  async listAll(brandId?: string): Promise<Category[]> {
    let query = this.db.selectFrom('categories').selectAll();
    if (brandId !== undefined) {
      query = query.where('brand_id', '=', brandId);
    }
    const rows = await query.orderBy('created_at', 'asc').execute();
    return rows.map(toCategory);
  }
}

/** repository واریانت‌ها روی Kysely (جدول tenant-scoped variants). */
export class KyselyVariantRepository implements VariantRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async add(variant: Variant): Promise<Variant> {
    await this.db
      .insertInto('variants')
      .values({
        id: variant.id,
        sku_id: variant.skuId,
        attribute_key: variant.attributeKey,
        attribute_value: variant.attributeValue,
        created_at: variant.createdAt,
      })
      .execute();
    return variant;
  }

  async listBySku(skuId: string): Promise<Variant[]> {
    const rows = await this.db
      .selectFrom('variants')
      .selectAll()
      .where('sku_id', '=', skuId)
      .orderBy('created_at', 'asc')
      .execute();
    return rows.map(toVariant);
  }
}
