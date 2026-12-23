/**
 * Inventory context — لایه presentation (Fastify routes).
 *
 * هر route فقط ورودی HTTP را اعتبارسنجی می‌کند، use case را فراخوانی می‌کند
 * و پاسخ استاندارد {data} را برمی‌گرداند. خطاهای دامنه با کدهای پایدار
 * (WAREHOUSE_NOT_FOUND، INSUFFICIENT_STOCK و ...) منتشر می‌شوند.
 *
 * tenant isolation: شناسه سازمان همیشه از هدر x-organization-id گرفته می‌شود
 * و هرگز از body؛ بنابراین سازمان نمی‌تواند به‌جای سازمان دیگری درخواست ثبت کند.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';

import { InventoryError } from '../domain/errors.js';
import { UnauthorizedError } from '../../shared/domain/errors.js';

import type {
  ConsumeReservationDeps,
  CreateLocationDeps,
  CreateLotDeps,
  CreateWarehouseDeps,
  GetLotDeps,
  ListStockMovementsDeps,
  ListWarehousesDeps,
  PostStockMovementDeps,
  ReleaseReservationDeps,
  ReserveStockDeps,
  ReverseStockMovementDeps,
  StockLevelDeps,
  TransferStockDeps,
} from '../application/index.js';
import {
  consumeReservationUseCase,
  createLocationUseCase,
  createLotUseCase,
  createWarehouseUseCase,
  getLot,
  getStockLevel,
  listStockMovements,
  listWarehouses,
  postStockMovement,
  releaseReservationUseCase,
  reserveStock,
  reverseStockMovement,
  transferStock,
} from '../application/index.js';

/** schema ورودی ساخت انبار. */
const createWarehouseSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  isActive: z.boolean().optional(),
});

/** schema ورودی ساخت موقعیت. */
const createLocationSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
});

/** schema ورودی ساخت لات. */
const createLotSchema = z.object({
  skuId: z.string().min(1).max(255).optional(),
  metalAccountId: z.string().min(1).max(255).optional(),
  locationId: z.string().min(1),
  weightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  fineness: z.number().int().min(1).max(1000),
});

/** schema ورودی رزرو موجودی. */
const reserveSchema = z.object({
  weightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  referenceType: z.enum(['sales_order', 'production_order', 'transfer', 'manual']),
  referenceId: z.string().min(1).max(255),
});

/** schema ورودی ثبت حرکت موجودی. */
const postMovementSchema = z.object({
  direction: z.enum(['in', 'out']),
  weightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  reason: z.enum(['transfer', 'issue', 'return', 'adjustment', 'reversal']),
  referenceType: z
    .enum(['sales_order', 'purchase_order', 'production_order', 'work_order', 'transfer', 'reservation', 'manual'])
    .default('manual'),
  referenceId: z.string().min(1).max(255).default('manual'),
  postedBy: z.string().min(1).max(255).default('system'),
  locationId: z.string().min(1).max(255).optional(),
});

/** schema ورودی معکوس‌کردن حرکت. */
const reverseMovementSchema = z.object({
  postedBy: z.string().min(1).max(255).default('system'),
});

/** schema ورودی انتقال موجودی. */
const transferSchema = z.object({
  fromLotId: z.string().min(1),
  toLotId: z.string().min(1),
  weightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  referenceType: z.enum(['transfer', 'manual']).default('transfer'),
  referenceId: z.string().min(1).max(255).default('manual'),
  postedBy: z.string().min(1).max(255).default('system'),
});

/** schema ورودی مصرف رزرو. */
const consumeReservationSchema = z.object({
  postedBy: z.string().min(1).max(255).default('system'),
});

/** استخراج شناسه سازمان جاری از هدر x-organization-id (tenant isolation). */
function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('هدر x-organization-id الزامی است.');
  }
  return raw;
}

/** وابستگی‌های routeهای Inventory. */
export interface InventoryRoutesDeps
  extends CreateWarehouseDeps,
    ListWarehousesDeps,
    CreateLocationDeps,
    CreateLotDeps,
    GetLotDeps,
    ReserveStockDeps,
    ReleaseReservationDeps,
    ConsumeReservationDeps,
    PostStockMovementDeps,
    ReverseStockMovementDeps,
    TransferStockDeps,
    ListStockMovementsDeps,
    StockLevelDeps {}

/** ثبت routeهای Inventory روی یک Fastify instance. */
export function registerInventoryRoutes(app: FastifyInstance, deps: InventoryRoutesDeps): void {
  // POST /warehouses — ایجاد انبار.
  app.post('/warehouses', async (request, reply) => {
    const parsed = createWarehouseSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const warehouse = await createWarehouseUseCase(deps, {
        organizationId: currentOrganizationId(request),
        code: parsed.data.code,
        name: parsed.data.name,
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      });
      reply.code(201);
      return { data: warehouse };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /warehouses — فهرست انبارهای سازمان جاری.
  app.get('/warehouses', async (request, reply) => {
    try {
      const query = z
        .object({
          limit: z.coerce.number().int().min(1).max(500).optional(),
          offset: z.coerce.number().int().min(0).optional(),
        })
        .parse(request.query);
      const warehouses = await listWarehouses(
        { warehouseRepository: deps.warehouseRepository },
        { organizationId: currentOrganizationId(request) },
      );
      const page = sliceList(warehouses, query);
      return {
        data: page.items,
        total: page.total,
        limit: page.limit,
        offset: page.offset,
        hasMore: page.hasMore,
      };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /warehouses/:id/locations — ایجاد موقعیت در انبار.
  app.post<{ Params: { id: string } }>('/warehouses/:id/locations', async (request, reply) => {
    const parsed = createLocationSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const location = await createLocationUseCase(deps, {
        organizationId: currentOrganizationId(request),
        warehouseId: request.params.id,
        code: parsed.data.code,
        name: parsed.data.name,
      });
      reply.code(201);
      return { data: location };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /lots — ایجاد لات.
  app.post('/lots', async (request, reply) => {
    const parsed = createLotSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const lot = await createLotUseCase(deps, {
        organizationId: currentOrganizationId(request),
        locationId: parsed.data.locationId,
        weightG: parsed.data.weightG,
        fineness: parsed.data.fineness,
        ...(parsed.data.skuId !== undefined ? { skuId: parsed.data.skuId } : {}),
        ...(parsed.data.metalAccountId !== undefined
          ? { metalAccountId: parsed.data.metalAccountId }
          : {}),
      });
      reply.code(201);
      return { data: lot };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /lots/:id — دریافت یک لات.
  app.get<{ Params: { id: string } }>('/lots/:id', async (request, reply) => {
    try {
      const lot = await getLot(
        { lotRepository: deps.lotRepository },
        { organizationId: currentOrganizationId(request), lotId: request.params.id },
      );
      return { data: lot };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /lots/:id/reserve — رزرو موجودی یک لات.
  app.post<{ Params: { id: string } }>('/lots/:id/reserve', async (request, reply) => {
    const parsed = reserveSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const reservation = await reserveStock(deps, {
        organizationId: currentOrganizationId(request),
        lotId: request.params.id,
        weightG: parsed.data.weightG,
        referenceType: parsed.data.referenceType,
        referenceId: parsed.data.referenceId,
      });
      reply.code(201);
      return { data: reservation };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /reservations/:id/release — آزادسازی رزرو.
  app.post<{ Params: { id: string } }>('/reservations/:id/release', async (request, reply) => {
    try {
      const reservation = await releaseReservationUseCase(
        { reservationRepository: deps.reservationRepository },
        { organizationId: currentOrganizationId(request), reservationId: request.params.id },
      );
      return { data: reservation };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /reservations/:id/consume — مصرف رزرو (ثبت حرکت خروج).
  app.post<{ Params: { id: string } }>('/reservations/:id/consume', async (request, reply) => {
    const parsed = consumeReservationSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const result = await consumeReservationUseCase(deps, {
        organizationId: currentOrganizationId(request),
        reservationId: request.params.id,
        postedBy: parsed.data.postedBy,
      });
      reply.code(201);
      return { data: result };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /lots/:id/movements — ثبت حرکت موجودی.
  app.post<{ Params: { id: string } }>('/lots/:id/movements', async (request, reply) => {
    const parsed = postMovementSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const movement = await postStockMovement(deps, {
        organizationId: currentOrganizationId(request),
        lotId: request.params.id,
        direction: parsed.data.direction,
        weightG: parsed.data.weightG,
        reason: parsed.data.reason,
        referenceType: parsed.data.referenceType,
        referenceId: parsed.data.referenceId,
        postedBy: parsed.data.postedBy,
        ...(parsed.data.locationId !== undefined ? { locationId: parsed.data.locationId } : {}),
      });
      reply.code(201);
      return { data: movement };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /stock-movements/:id/reverse — معکوس‌کردن یک حرکت (idempotent).
  app.post<{ Params: { id: string } }>('/stock-movements/:id/reverse', async (request, reply) => {
    const parsed = reverseMovementSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const reversal = await reverseStockMovement(deps, {
        organizationId: currentOrganizationId(request),
        movementId: request.params.id,
        postedBy: parsed.data.postedBy,
      });
      reply.code(201);
      return { data: reversal };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // POST /stock/transfer — انتقال موجودی بین دو لات.
  app.post('/stock/transfer', async (request, reply) => {
    const parsed = transferSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const result = await transferStock(deps, {
        organizationId: currentOrganizationId(request),
        fromLotId: parsed.data.fromLotId,
        toLotId: parsed.data.toLotId,
        weightG: parsed.data.weightG,
        referenceType: parsed.data.referenceType,
        referenceId: parsed.data.referenceId,
        postedBy: parsed.data.postedBy,
      });
      reply.code(201);
      return { data: result };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /lots/:id/movements — فهرست حرکات یک لات.
  app.get<{ Params: { id: string } }>('/lots/:id/movements', async (request, reply) => {
    try {
      const movements = await listStockMovements(
        { stockMovementRepository: deps.stockMovementRepository },
        { organizationId: currentOrganizationId(request), lotId: request.params.id },
      );
      return { data: movements };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  // GET /lots/:id/stock-level — سطح موجودی یک لات.
  app.get<{ Params: { id: string } }>('/lots/:id/stock-level', async (request, reply) => {
    try {
      const level = await getStockLevel(deps, {
        organizationId: currentOrganizationId(request),
        lotId: request.params.id,
      });
      return { data: level };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });
}

/** نگاشت خطاهای دامنه به پاسخ HTTP. */
function handleDomainError(
  error: unknown,
  reply: { code: (status: number) => unknown },
): { error: { code: string; message: string } } {
  if (error instanceof InventoryError) {
    reply.code(error.statusCode);
    return { error: { code: error.code, message: error.message } };
  }
  throw error;
}
