/**
 * Catalog context — routeهای Fastify (خانواده، طرح، SKU، واریانت، projection).
 * routeهای برند/دسته‌بندی در catalog-taxonomy.routes.ts هستند (line gate).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * دو endpoint متمایز برای projection:
 * - GET /catalog/public: projection عمومی، بدون احراز هویت سازمان، فقط آیتم‌های عمومی.
 * - GET /catalog/private: نمای کامل داخلی، نیاز به احراز هویت سازمان (x-organization-id).
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { registerCatalogTaxonomyRoutes } from './catalog-taxonomy.routes.js';
import { currentOrganizationId } from './catalog-http.js';
import { createFamilyUseCase } from '../application/create-family.js';
import { listFamilies } from '../application/list-families.js';
import { createDesignUseCase } from '../application/create-design.js';
import { listDesigns } from '../application/list-designs.js';
import { createSkuUseCase } from '../application/create-sku.js';
import { listSkus } from '../application/list-skus.js';
import { addVariantUseCase } from '../application/add-variant.js';
import { listVariantsUseCase } from '../application/list-variants.js';
import { getPublicCatalog } from '../application/get-public-catalog.js';
import { getPrivateCatalog } from '../application/get-private-catalog.js';
import { getComplianceDataUseCase, rejectComplianceDataUseCase, upsertComplianceDataUseCase, verifyComplianceDataUseCase } from '../application/compliance.js';
import type { ComplianceDataRepository } from '../application/compliance.js';
import { createListingUseCase, listListingsUseCase, publishListingUseCase, unpublishListingUseCase } from '../application/listings.js';
import type { PublicListingRepository } from '../application/listings.js';
import { InMemoryComplianceDataRepository, InMemoryPublicListingRepository } from '../infrastructure/compliance-listing.repository.js';
import { ListingVisibility } from '../domain/public-listing.js';
import type {
  BrandRepository,
  CategoryRepository,
  Clock,
  DesignRepository,
  FamilyRepository,
  IdGenerator,
  SkuRepository,
  VariantRepository,
} from '../application/ports.js';

/** schema ورودی ایجاد خانواده. */
const createFamilySchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
});

/** schema ورودی ایجاد طرح. */
const createDesignSchema = z.object({
  familyId: z.string().min(1),
  code: z.string().min(1).max(64),
  name: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
  defaultFineness: z.number().int().min(1).max(1000).optional(),
  defaultWeightG: z.string().regex(/^\d{1,14}(?:\.\d{1,6})?$/).optional(),
});

/** schema ورودی ایجاد SKU. */
const createSkuSchema = z.object({
  designId: z.string().min(1),
  categoryId: z.string().min(1),
  skuCode: z.string().min(1).max(64),
  barcode: z.string().max(64).optional(),
  description: z.string().max(1000).optional(),
});

/** schema ورودی افزودن واریانت. */
const addVariantSchema = z.object({
  attributeKey: z.string().min(1).max(64),
  attributeValue: z.string().min(1).max(128),
});

/** schema پارامترهای مسیر SKU. */
const skuParamsSchema = z.object({
  id: z.string().min(1),
});

/** وابستگی‌های تزریق‌شونده به routeهای catalog. */
export interface CatalogRoutesDeps {
  brandRepository: BrandRepository;
  categoryRepository: CategoryRepository;
  familyRepository: FamilyRepository;
  designRepository: DesignRepository;
  skuRepository: SkuRepository;
  variantRepository: VariantRepository;
  complianceRepository?: ComplianceDataRepository;
  listingRepository?: PublicListingRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ثبت routeهای catalog روی instance. */
/** schema بدنه شناسه انطباق. */
const complianceBodySchema = z.object({
  manufacturerCode: z.string().min(1).max(64),
  standardMark: z.string().max(64).nullable().optional(),
  assayReference: z.string().max(128).nullable().optional(),
  certificateDocumentId: z.string().min(1).max(128).nullable().optional(),
});

/** schema بدنه تأیید انطباق. */
const verifyComplianceBodySchema = z.object({
  verifiedSource: z.string().min(1).max(128),
});

/** schema ساخت آگهی. */
const createListingBodySchema = z.object({
  skuId: z.string().min(1),
  publicDescription: z.string().max(2000).nullable().optional(),
  displayPriceSnapshotId: z.string().min(1).nullable().optional(),
});

/** schema انتشار آگهی. */
const publishListingBodySchema = z.object({
  visibility: z.enum([ListingVisibility.Unlisted, ListingVisibility.Public]),
  consentGivenBy: z.string().min(1),
});


export function registerCatalogRoutes(
  app: FastifyInstance,
  deps: CatalogRoutesDeps,
): void {
  registerCatalogTaxonomyRoutes(app, deps);

  // POST /catalog/families — ایجاد خانواده محصول.
  app.post('/catalog/families', async (request, reply) => {
    const body = createFamilySchema.parse(request.body);
    const result = await createFamilyUseCase(
      {
        familyRepository: deps.familyRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        code: body.code,
        name: body.name,
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
    );
    return reply.status(201).send({
      id: result.id,
      organizationId: result.organizationId,
      code: result.code,
      name: result.name,
      description: result.description,
      isActive: result.isActive,
      createdAt: result.createdAt.toISOString(),
    });
  });

  // GET /catalog/families — فهرست خانواده‌های سازمان (صفحه‌بندی کرسری اختیاری).
  app.get('/catalog/families', async (request, reply) => {
    const query = z
      .object({
        cursor: z.string().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const result = await listFamilies(
      { familyRepository: deps.familyRepository },
      {
        organizationId: currentOrganizationId(request),
        ...(query.cursor !== undefined || query.limit !== undefined
          ? {
              paging: {
                ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
                ...(query.limit !== undefined ? { limit: query.limit } : {}),
              },
            }
          : {}),
      },
    );
    return reply.status(200).send({
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
      nextCursor: result.nextCursor,
    });
  });

  // POST /catalog/designs — ایجاد طرح.
  app.post('/catalog/designs', async (request, reply) => {
    const body = createDesignSchema.parse(request.body);
    const result = await createDesignUseCase(
      {
        designRepository: deps.designRepository,
        familyRepository: deps.familyRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        familyId: body.familyId,
        code: body.code,
        name: body.name,
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.defaultFineness !== undefined ? { defaultFineness: body.defaultFineness } : {}),
        ...(body.defaultWeightG !== undefined ? { defaultWeightG: body.defaultWeightG } : {}),
      },
    );
    return reply.status(201).send({
      id: result.id,
      organizationId: result.organizationId,
      familyId: result.familyId,
      code: result.code,
      name: result.name,
      description: result.description,
      defaultFineness: result.defaultFineness,
      defaultWeightG: result.defaultWeightG,
      isActive: result.isActive,
      createdAt: result.createdAt.toISOString(),
    });
  });

  // GET /catalog/designs — فهرست طرح‌ها (فیلتر اختیاری familyId + صفحه‌بندی کرسری اختیاری).
  app.get('/catalog/designs', async (request, reply) => {
    const query = z
      .object({
        familyId: z.string().min(1).optional(),
        cursor: z.string().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const result = await listDesigns(
      {
        designRepository: deps.designRepository,
        familyRepository: deps.familyRepository,
      },
      {
        organizationId: currentOrganizationId(request),
        ...(query.familyId !== undefined ? { familyId: query.familyId } : {}),
        ...(query.cursor !== undefined || query.limit !== undefined
          ? {
              paging: {
                ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
                ...(query.limit !== undefined ? { limit: query.limit } : {}),
              },
            }
          : {}),
      },
    );
    return reply.status(200).send({
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
      nextCursor: result.nextCursor,
    });
  });

  // POST /catalog/skus — ایجاد واحد فروش.
  app.post('/catalog/skus', async (request, reply) => {
    const body = createSkuSchema.parse(request.body);
    const result = await createSkuUseCase(
      {
        skuRepository: deps.skuRepository,
        designRepository: deps.designRepository,
        categoryRepository: deps.categoryRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        designId: body.designId,
        categoryId: body.categoryId,
        skuCode: body.skuCode,
        ...(body.barcode !== undefined ? { barcode: body.barcode } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
    );
    return reply.status(201).send({
      id: result.id,
      organizationId: result.organizationId,
      designId: result.designId,
      categoryId: result.categoryId,
      skuCode: result.skuCode,
      barcode: result.barcode,
      description: result.description,
      isActive: result.isActive,
      createdAt: result.createdAt.toISOString(),
    });
  });

  // GET /catalog/skus — فهرست واحدهای فروش (فیلتر اختیاری designId + صفحه‌بندی کرسری اختیاری).
  app.get('/catalog/skus', async (request, reply) => {
    const query = z
      .object({
        designId: z.string().min(1).optional(),
        cursor: z.string().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const result = await listSkus(
      {
        skuRepository: deps.skuRepository,
        designRepository: deps.designRepository,
      },
      {
        organizationId: currentOrganizationId(request),
        ...(query.designId !== undefined ? { designId: query.designId } : {}),
        ...(query.cursor !== undefined || query.limit !== undefined
          ? {
              paging: {
                ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
                ...(query.limit !== undefined ? { limit: query.limit } : {}),
              },
            }
          : {}),
      },
    );
    return reply.status(200).send({
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
      nextCursor: result.nextCursor,
    });
  });

  // POST /catalog/skus/:id/variants — افزودن واریانت به SKU.
  app.post('/catalog/skus/:id/variants', async (request, reply) => {
    const params = skuParamsSchema.parse(request.params);
    const body = addVariantSchema.parse(request.body);
    const result = await addVariantUseCase(
      {
        variantRepository: deps.variantRepository,
        skuRepository: deps.skuRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        skuId: params.id,
        attributeKey: body.attributeKey,
        attributeValue: body.attributeValue,
      },
    );
    return reply.status(201).send({
      id: result.id,
      skuId: result.skuId,
      attributeKey: result.attributeKey,
      attributeValue: result.attributeValue,
      createdAt: result.createdAt.toISOString(),
    });
  });

  // GET /catalog/skus/:id/variants — فهرست واریانت‌های SKU (صفحه‌بندی کرسری اختیاری).
  app.get('/catalog/skus/:id/variants', async (request, reply) => {
    const params = skuParamsSchema.parse(request.params);
    const query = z
      .object({
        cursor: z.string().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const result = await listVariantsUseCase(
      {
        variantRepository: deps.variantRepository,
        skuRepository: deps.skuRepository,
      },
      {
        organizationId: currentOrganizationId(request),
        skuId: params.id,
        ...(query.cursor !== undefined || query.limit !== undefined
          ? {
              paging: {
                ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
                ...(query.limit !== undefined ? { limit: query.limit } : {}),
              },
            }
          : {}),
      },
    );
    return reply.status(200).send({
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
      nextCursor: result.nextCursor,
    });
  });

  // GET /catalog/public — projection عمومی (بدون احراز هویت سازمان).
  app.get('/catalog/public', async (request, reply) => {
    const query = z
      .object({
        familyId: z.string().min(1).optional(),
        q: z.string().min(1).max(100).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const result = await getPublicCatalog(
      {
        brandRepository: deps.brandRepository,
        categoryRepository: deps.categoryRepository,
        familyRepository: deps.familyRepository,
        designRepository: deps.designRepository,
        skuRepository: deps.skuRepository,
        variantRepository: deps.variantRepository,
      },
      {
        ...(query.familyId !== undefined ? { familyId: query.familyId } : {}),
        ...(query.q !== undefined ? { q: query.q } : {}),
        ...(query.limit !== undefined ? { limit: query.limit } : {}),
        ...(query.offset !== undefined ? { offset: query.offset } : {}),
      },
    );
    return reply.status(200).send({ items: result.items });
  });

  // GET /catalog/private — نمای کامل داخلی (نیاز به احراز هویت سازمان).
  app.get('/catalog/private', async (request, reply) => {
    const query = z
      .object({ familyId: z.string().min(1).optional() })
      .parse(request.query);
    const result = await getPrivateCatalog(
      {
        brandRepository: deps.brandRepository,
        categoryRepository: deps.categoryRepository,
        familyRepository: deps.familyRepository,
        designRepository: deps.designRepository,
        skuRepository: deps.skuRepository,
        variantRepository: deps.variantRepository,
      },
      {
        organizationId: currentOrganizationId(request),
        ...(query.familyId !== undefined ? { familyId: query.familyId } : {}),
      },
    );
    return reply.status(200).send({ items: result.items });
  });

/** مخازن انطباق/آگهی با fallback سازگار با تست‌های قدیمی. */
function complianceDepsOf(deps: { complianceRepository?: ComplianceDataRepository; skuRepository: import('../application/ports.js').SkuRepository; idGenerator: import('../application/ports.js').IdGenerator }) {
  return {
    complianceRepository: deps.complianceRepository ?? new InMemoryComplianceDataRepository(),
    skuRepository: deps.skuRepository,
    idGenerator: deps.idGenerator,
  };
}

function listingDepsOf(deps: { listingRepository?: PublicListingRepository; skuRepository: import('../application/ports.js').SkuRepository; idGenerator: import('../application/ports.js').IdGenerator }) {
  return {
    listingRepository: deps.listingRepository ?? new InMemoryPublicListingRepository(),
    skuRepository: deps.skuRepository,
    idGenerator: deps.idGenerator,
  };
}

  // PUT /catalog/skus/:id/compliance — ثبت شناسه انطباق SKU.
  app.put('/catalog/skus/:id/compliance', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = complianceBodySchema.parse(request.body);
    const record = await upsertComplianceDataUseCase(complianceDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      skuId: id,
      manufacturerCode: body.manufacturerCode,
      standardMark: body.standardMark ?? null,
      assayReference: body.assayReference ?? null,
      certificateDocumentId: body.certificateDocumentId ?? null,
    });
    return reply.status(200).send({ data: record });
  });

  // GET /catalog/skus/:id/compliance — خوانش شناسه انطباق SKU.
  app.get('/catalog/skus/:id/compliance', async (request) => {
    const { id } = request.params as { id: string };
    const record = await getComplianceDataUseCase(complianceDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      skuId: id,
    });
    return { data: record };
  });

  // POST /catalog/skus/:id/compliance/verify — تأیید رسمی رکورد انطباق.
  app.post('/catalog/skus/:id/compliance/verify', async (request) => {
    const { id } = request.params as { id: string };
    const body = verifyComplianceBodySchema.parse(request.body);
    const record = await verifyComplianceDataUseCase(complianceDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      skuId: id,
      verifiedSource: body.verifiedSource,
    });
    return { data: record };
  });

  // POST /catalog/skus/:id/compliance/reject — رد رکورد انطباق.
  app.post('/catalog/skus/:id/compliance/reject', async (request) => {
    const { id } = request.params as { id: string };
    const record = await rejectComplianceDataUseCase(complianceDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      skuId: id,
    });
    return { data: record };
  });
  // POST /catalog/listings — ساخت آگهی خصوصی برای SKU.
  app.post('/catalog/listings', async (request, reply) => {
    const body = createListingBodySchema.parse(request.body);
    const listing = await createListingUseCase(listingDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      skuId: body.skuId,
      publicDescription: body.publicDescription ?? null,
      displayPriceSnapshotId: body.displayPriceSnapshotId ?? null,
    });
    return reply.status(201).send({ data: listing });
  });

  // GET /catalog/listings — فهرست آگهی‌های سازمان.
  app.get('/catalog/listings', async (request) => {
    const items = await listListingsUseCase(listingDepsOf(deps), {
      organizationId: currentOrganizationId(request),
    });
    return { data: items, total: items.length };
  });

  // POST /catalog/listings/:id/publish — انتشار با consent مالک داده.
  app.post('/catalog/listings/:id/publish', async (request) => {
    const { id } = request.params as { id: string };
    const body = publishListingBodySchema.parse(request.body);
    const listing = await publishListingUseCase(listingDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      listingId: id,
      visibility: body.visibility,
      consentGivenBy: body.consentGivenBy,
    });
    return { data: listing };
  });

  // POST /catalog/listings/:id/unpublish — لغو انتشار.
  app.post('/catalog/listings/:id/unpublish', async (request) => {
    const { id } = request.params as { id: string };
    const listing = await unpublishListingUseCase(listingDepsOf(deps), {
      organizationId: currentOrganizationId(request),
      listingId: id,
    });
    return { data: listing };
  });
}
