/**
 * Catalog context — routeهای Fastify (خانواده، طرح، SKU، واریانت، projection).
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
import { UnauthorizedError } from '../../shared/domain/errors.js';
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
import type {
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
  familyRepository: FamilyRepository;
  designRepository: DesignRepository;
  skuRepository: SkuRepository;
  variantRepository: VariantRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** استخراج شناسه سازمان جاری از هدر (تا P3.10). */
function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('هدر x-organization-id الزامی است.');
  }
  return raw;
}

/** ثبت routeهای catalog روی instance. */
export function registerCatalogRoutes(
  app: FastifyInstance,
  deps: CatalogRoutesDeps,
): void {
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
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        designId: body.designId,
        skuCode: body.skuCode,
        ...(body.barcode !== undefined ? { barcode: body.barcode } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
    );
    return reply.status(201).send({
      id: result.id,
      organizationId: result.organizationId,
      designId: result.designId,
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
}
