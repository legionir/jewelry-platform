/**
 * Catalog context — routeهای Fastify برند و دسته‌بندی (taxonomy کاتالوگ).
 *
 * از catalog.routes.ts جدا شده تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * ثبت این routeها از registerCatalogRoutes انجام می‌شود؛ نقطه ورود تست‌ها
 * و routes/index.ts بدون تغییر مانده است.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createBrandUseCase } from '../application/create-brand.js';
import { listBrands } from '../application/list-brands.js';
import { createCategoryUseCase } from '../application/create-category.js';
import { listCategories } from '../application/list-categories.js';
import type {
  BrandRepository,
  CategoryRepository,
  Clock,
  IdGenerator,
} from '../application/ports.js';
import { currentOrganizationId } from './catalog-http.js';

/** schema ورودی ایجاد برند. */
const createBrandSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
});

/** schema ورودی ایجاد دسته‌بندی. */
const createCategorySchema = z.object({
  brandId: z.string().min(1),
  code: z.string().min(1).max(64),
  name: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
});

/** وابستگی‌های تزریق‌شونده به routeهای taxonomy. */
export interface CatalogTaxonomyRoutesDeps {
  brandRepository: BrandRepository;
  categoryRepository: CategoryRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ثبت routeهای برند و دسته‌بندی روی instance. */
export function registerCatalogTaxonomyRoutes(
  app: FastifyInstance,
  deps: CatalogTaxonomyRoutesDeps,
): void {
  // POST /catalog/brands — ایجاد برند.
  app.post('/catalog/brands', async (request, reply) => {
    const body = createBrandSchema.parse(request.body);
    const result = await createBrandUseCase(
      {
        brandRepository: deps.brandRepository,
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

  // GET /catalog/brands — فهرست برندهای سازمان (صفحه‌بندی کرسری اختیاری).
  app.get('/catalog/brands', async (request, reply) => {
    const query = z
      .object({
        cursor: z.string().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const result = await listBrands(
      { brandRepository: deps.brandRepository },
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

  // POST /catalog/categories — ایجاد دسته‌بندی.
  app.post('/catalog/categories', async (request, reply) => {
    const body = createCategorySchema.parse(request.body);
    const result = await createCategoryUseCase(
      {
        categoryRepository: deps.categoryRepository,
        brandRepository: deps.brandRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: currentOrganizationId(request),
        brandId: body.brandId,
        code: body.code,
        name: body.name,
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
    );
    return reply.status(201).send({
      id: result.id,
      organizationId: result.organizationId,
      brandId: result.brandId,
      code: result.code,
      name: result.name,
      description: result.description,
      isActive: result.isActive,
      createdAt: result.createdAt.toISOString(),
    });
  });

  // GET /catalog/categories — فهرست دسته‌بندی‌ها (فیلتر اختیاری brandId + صفحه‌بندی کرسری اختیاری).
  app.get('/catalog/categories', async (request, reply) => {
    const query = z
      .object({
        brandId: z.string().min(1).optional(),
        cursor: z.string().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);
    const result = await listCategories(
      { categoryRepository: deps.categoryRepository },
      {
        organizationId: currentOrganizationId(request),
        ...(query.brandId !== undefined ? { brandId: query.brandId } : {}),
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
}
