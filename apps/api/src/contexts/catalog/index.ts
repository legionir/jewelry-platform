/**
 * Public API of the `catalog` context.
 *
 * Other contexts may only import from this file, never from
 * `catalog/domain`, `catalog/application`, `catalog/infrastructure` or
 * `catalog/presentation` directly.
 */

export const CATALOG_CONTEXT = 'catalog';

// domain — entityها و توابع ساخت
export type { Family, CreateFamilyInput } from './domain/family.js';
export { createFamily, isValidFamilyCode } from './domain/family.js';
export type { Design, CreateDesignInput } from './domain/design.js';
export { createDesign, normalizeWeightG, assertValidWeightG, assertValidFineness } from './domain/design.js';
export type { Sku, CreateSkuInput } from './domain/sku.js';
export { createSku, isValidSkuCode } from './domain/sku.js';
export type { Variant, AddVariantInput } from './domain/variant.js';
export { addVariant, listVariants } from './domain/variant.js';

// domain — projection خصوصی/عمومی
export type { PrivateCatalogItem, PublicCatalogItem } from './domain/projection.js';
export { toPublicProjection, assertPublicSafe, PRIVATE_FIELDS } from './domain/projection.js';

// domain — خطاها
export {
  CatalogError,
  FamilyNotFoundError,
  DesignNotFoundError,
  SkuNotFoundError,
  DuplicateSkuCodeError,
  InvalidWeightError,
  InvalidFinenessError,
  PrivateFieldLeakError,
} from './domain/errors.js';

// application — use caseها
export { createFamilyUseCase, listFamilies } from './application/index.js';
export { createDesignUseCase, listDesigns } from './application/index.js';
export { createSkuUseCase, listSkus } from './application/index.js';
export { addVariantUseCase, listVariantsUseCase } from './application/index.js';
export { getPublicCatalog, getPrivateCatalog } from './application/index.js';

// application — پورت‌ها
export type {
  FamilyRepository,
  DesignRepository,
  SkuRepository,
  VariantRepository,
  IdGenerator,
  Clock,
} from './application/ports.js';
export { systemClock, uuidGenerator } from './application/ports.js';

// infrastructure — پیاده‌سازی‌های in-memory برای تست
export {
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
  InMemoryVariantRepository,
} from './infrastructure/in-memory.repositories.js';

// presentation — routeها
export { registerCatalogRoutes } from './presentation/catalog.routes.js';
export type { CatalogRoutesDeps } from './presentation/catalog.routes.js';
