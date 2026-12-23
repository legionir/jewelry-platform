/*
 * Production context — لایه presentation (Fastify routes).
 *
 * هر route فقط ورودی HTTP را اعتبارسنجی می‌کند، use case را فراخوانی می‌کند
 * و پاسخ استاندارد {data} را برمی‌گرداند. خطاهای دامنه با کدهای پایدار
 * (PRODUCTION_ORDER_NOT_FOUND، INVALID_BOM و ...) منتشر می‌شوند.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createProductionOrderUseCase } from '../application/create-production-order.js';
import { releaseProductionOrderUseCase } from '../application/release-production-order.js';
import { updateProductionOrderStatusUseCase } from '../application/update-production-order-status.js';
import { listProductionOrders } from '../application/list-production-orders.js';
import { getProductionOrder } from '../application/get-production-order.js';
import { createBom, createNextBomVersion } from '../domain/bom.js';
import { createRouting, createNextRoutingVersion } from '../domain/routing.js';
import { buildPlanningBoard } from '../domain/planning.js';
import { ProductionError } from '../domain/errors.js';
import { createKarigarUseCase } from '../application/create-karigar.js';
import { setKarigarRateUseCase } from '../application/set-karigar-rate.js';
import { listKarigars } from '../application/list-karigars.js';
import { getKarigar } from '../application/get-karigar.js';
import { createWorkOrderUseCase } from '../application/create-work-order.js';
import { listWorkOrders } from '../application/list-work-orders.js';
import { getWorkOrder } from '../application/get-work-order.js';
import { releaseWorkOrderUseCase } from '../application/release-work-order.js';
import { assignOperationUseCase } from '../application/assign-operation.js';
import { changeOperationStatusUseCase } from '../application/change-operation-status.js';
import { cancelWorkOrderUseCase } from '../application/cancel-work-order.js';
import { createJobTicketUseCase } from '../application/create-job-ticket.js';
import { listJobTickets } from '../application/list-job-tickets.js';
import { getJobTicket } from '../application/get-job-ticket.js';
import { issueMaterialUseCase } from '../application/issue-material.js';
import { returnMaterialUseCase } from '../application/return-material.js';
import { closeJobTicketUseCase } from '../application/close-job-ticket.js';
import { recordMaterialTransactionUseCase } from '../application/record-material-transaction.js';
import { recordQcUseCase } from '../application/record-qc.js';
import { postFinishedGoodsReceiptUseCase } from '../application/post-finished-goods-receipt.js';
import type {
  BomRepository,
  Clock,
  FinishedGoodsReceiptRepository,
  IdGenerator,
  JobTicketRepository,
  KarigarRepository,
  MaterialTransactionRepository,
  ProductionAuditRepository,
  ProductionOrderRepository,
  QcRepository,
  RoutingRepository,
  WorkOrderRepository,
} from '../application/ports.js';

/** وابستگی‌های routeهای production. */
export interface ProductionRoutesDeps {
  productionOrderRepository: ProductionOrderRepository;
  bomRepository: BomRepository;
  routingRepository: RoutingRepository;
  productionAuditRepository: ProductionAuditRepository;
  karigarRepository: KarigarRepository;
  workOrderRepository: WorkOrderRepository;
  jobTicketRepository: JobTicketRepository;
  materialTransactionRepository: MaterialTransactionRepository;
  qcRepository: QcRepository;
  finishedGoodsReceiptRepository: FinishedGoodsReceiptRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** شناسهٔ سازمان فعال از هدر (در غیر این صورت خطای احراز هویت بالادست). */
function organizationIdFromRequest(request: { headers: Record<string, unknown> }): string {
  const header = request.headers['x-organization-id'];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ProductionError('ORGANIZATION_ID_REQUIRED', 'هدر x-organization-id الزامی است.', 401);
  }
  return value.trim();
}

/** شناسهٔ اجراکنندهٔ عملیات از هدر (در غیر این صورت actor ناشناس). */
function actorIdFromRequest(request: {
  user?: { id: string } | null;
  headers: Record<string, unknown>;
}): string {
  // اگر guard سوار باشد، فقط هویت توکن معتبر است؛ هدر x-actor-id فقط در تست‌های per-context.
  if (request.user !== undefined && request.user !== null) {
    return request.user.id;
  }
  const header = request.headers['x-actor-id'];
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : 'system';
}

import {
  createOrderSchema,
  statusSchema,
  createBomSchema,
  createRoutingSchema,
  nextVersionSchema,
  planningQuerySchema,
  createKarigarSchema,
  listKarigarsQuerySchema,
  setKarigarRateSchema,
  createWorkOrderSchema,
  listWorkOrdersQuerySchema,
  assignOperationSchema,
  operationStatusSchema,
  cancelSchema,
  createJobTicketSchema,
  listJobTicketsQuerySchema,
  materialIssueSchema,
  materialReturnSchema,
  closeJobTicketSchema,
  recordMaterialTransactionSchema,
  recordQcSchema,
  postFinishedGoodsReceiptSchema
} from './production.schemas.js';


/** ثبت routeهای context production روی یک Fastify instance. */
export function registerProductionRoutes(app: FastifyInstance, deps: ProductionRoutesDeps): void {
  app.post('/production-orders', async (request, reply) => {
    const body = createOrderSchema.parse(request.body);
    const order = await createProductionOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      code: body.code,
      productId: body.productId,
      quantity: body.quantity,
      requestedDate: new Date(body.requestedDate),
      promisedDate:
        body.promisedDate === undefined || body.promisedDate === null
          ? null
          : new Date(body.promisedDate),
      ...(body.priority === undefined ? {} : { priority: body.priority }),
      notes: body.notes ?? null,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: order };
  });

  app.get('/production-orders', async (request) => {
    const query = z
      .object({
        status: statusSchema.optional(),
        productId: z.string().min(1).optional(),
        limit: z.coerce.number().int().positive().max(500).optional(),
        offset: z.coerce.number().int().min(0).max(100000).optional(),
      })
      .parse(request.query);
    const result = await listProductionOrders(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.productId === undefined ? {} : { productId: query.productId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.get('/production-orders/:id', async (request) => {
    const { id } = request.params as { id: string };
    const order = await getProductionOrder(deps, {
      organizationId: organizationIdFromRequest(request),
      productionOrderId: id,
    });
    return { data: order };
  });

  app.post('/production-orders/:id/release', async (request) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        bomVersionId: z.string().min(1).optional(),
        routingVersionId: z.string().min(1).optional(),
      })
      .parse(request.body ?? {});
    const order = await releaseProductionOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      productionOrderId: id,
      actorId: actorIdFromRequest(request),
      ...(body.bomVersionId === undefined ? {} : { bomVersionId: body.bomVersionId }),
      ...(body.routingVersionId === undefined ? {} : { routingVersionId: body.routingVersionId }),
    });
    return { data: order };
  });

  app.patch('/production-orders/:id/status', async (request) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        status: statusSchema,
        reason: z.string().max(2000).nullable().optional(),
      })
      .parse(request.body);
    const order = await updateProductionOrderStatusUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      productionOrderId: id,
      status: body.status,
      actorId: actorIdFromRequest(request),
      reason: body.reason ?? null,
    });
    return { data: order };
  });

  app.post('/boms', async (request, reply) => {
    const body = createBomSchema.parse(request.body);
    const bom = createBom({
      id: deps.idGenerator.generate(),
      organizationId: organizationIdFromRequest(request),
      productId: body.productId,
      version: body.version,
      components: body.components,
      validFrom: new Date(body.validFrom),
      validTo:
        body.validTo === undefined || body.validTo === null ? null : new Date(body.validTo),
      createdAt: deps.clock.now(),
      createdBy: body.createdBy,
    });
    await deps.bomRepository.create(bom);
    reply.code(201);
    return { data: bom };
  });

  app.post('/boms/:id/next-version', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = nextVersionSchema.parse(request.body);
    const organizationId = organizationIdFromRequest(request);
    const previous = await deps.bomRepository.findById(organizationId, id);
    if (previous === null) {
      throw new ProductionError('BOM_NOT_FOUND', `نسخهٔ BOM یافت نشد: ${id}`, 404);
    }
    const { previous: closedPrevious, next } = createNextBomVersion(previous, {
      id: deps.idGenerator.generate(),
      components: body.components ?? previous.components,
      validFrom: new Date(body.validFrom),
      createdAt: deps.clock.now(),
      createdBy: body.createdBy,
    });
    await deps.bomRepository.closeVersion(organizationId, previous.id, closedPrevious.validTo!);
    await deps.bomRepository.create(next);
    reply.code(201);
    return { data: next };
  });

  app.post('/routings', async (request, reply) => {
    const body = createRoutingSchema.parse(request.body);
    const routing = createRouting({
      id: deps.idGenerator.generate(),
      organizationId: organizationIdFromRequest(request),
      productId: body.productId,
      version: body.version,
      operations: body.operations,
      validFrom: new Date(body.validFrom),
      validTo:
        body.validTo === undefined || body.validTo === null ? null : new Date(body.validTo),
      createdAt: deps.clock.now(),
      createdBy: body.createdBy,
    });
    await deps.routingRepository.create(routing);
    reply.code(201);
    return { data: routing };
  });

  app.post('/routings/:id/next-version', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = nextVersionSchema.parse(request.body);
    const organizationId = organizationIdFromRequest(request);
    const previous = await deps.routingRepository.findById(organizationId, id);
    if (previous === null) {
      throw new ProductionError('ROUTING_NOT_FOUND', `نسخهٔ routing یافت نشد: ${id}`, 404);
    }
    const { previous: closedPrevious, next } = createNextRoutingVersion(previous, {
      id: deps.idGenerator.generate(),
      operations: body.operations ?? previous.operations,
      validFrom: new Date(body.validFrom),
      createdAt: deps.clock.now(),
      createdBy: body.createdBy,
    });
    await deps.routingRepository.closeVersion(organizationId, previous.id, closedPrevious.validTo!);
    await deps.routingRepository.create(next);
    reply.code(201);
    return { data: next };
  });

  app.get('/planning-board', async (request) => {
    const query = planningQuerySchema.parse(request.query);
    const organizationId = organizationIdFromRequest(request);
    const orders = await deps.productionOrderRepository.listByOrganization(organizationId);
    const routingIds = [...new Set(orders.items.map((order) => order.routingVersionId))].filter(
      (id): id is string => id !== null,
    );
    const routings = await Promise.all(
      routingIds.map((id) => deps.routingRepository.findById(organizationId, id)),
    );
    const board = buildPlanningBoard({
      organizationId,
      generatedAt: deps.clock.now(),
      orders: orders.items,
      routings: routings.filter((routing) => routing !== null),
      ...(query.workCenterCapacities === undefined
        ? {}
        : { workCenterCapacities: query.workCenterCapacities }),
    });
    return { data: board };
  });

  app.post('/karigars', async (request, reply) => {
    const body = createKarigarSchema.parse(request.body);
    const karigar = await createKarigarUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      code: body.code,
      name: body.name,
      type: body.type,
      phone: body.phone ?? null,
      skills: body.skills ?? [],
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: karigar };
  });

  app.get('/karigars', async (request) => {
    const query = listKarigarsQuerySchema.parse(request.query);
    const result = await listKarigars(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.type === undefined ? {} : { type: query.type }),
      ...(query.skill === undefined ? {} : { skill: query.skill }),
      ...(query.active === undefined ? {} : { active: query.active === 'true' }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result };
  });

  app.get('/karigars/:id', async (request) => {
    const { id } = request.params as { id: string };
    const karigar = await getKarigar(deps, {
      organizationId: organizationIdFromRequest(request),
      karigarId: id,
    });
    return { data: karigar };
  });

  app.post('/karigars/:id/rates', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = setKarigarRateSchema.parse(request.body);
    const karigar = await setKarigarRateUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      karigarId: id,
      operationType: body.operationType,
      amount: body.amount,
      unit: body.unit,
      effectiveFrom: new Date(body.effectiveFrom),
      validTo: body.validTo === undefined || body.validTo === null ? null : new Date(body.validTo),
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: karigar };
  });

  app.post('/production-orders/:id/work-orders', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = createWorkOrderSchema.parse(request.body);
    const workOrder = await createWorkOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      code: body.code,
      productionOrderId: id,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: workOrder };
  });

  app.get('/work-orders', async (request) => {
    const query = listWorkOrdersQuerySchema.parse(request.query);
    const result = await listWorkOrders(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.productionOrderId === undefined ? {} : { productionOrderId: query.productionOrderId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result };
  });

  app.get('/work-orders/:id', async (request) => {
    const { id } = request.params as { id: string };
    const workOrder = await getWorkOrder(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
    });
    return { data: workOrder };
  });

  app.post('/work-orders/:id/release', async (request) => {
    const { id } = request.params as { id: string };
    const workOrder = await releaseWorkOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
      actorId: actorIdFromRequest(request),
    });
    return { data: workOrder };
  });

  app.post('/work-orders/:id/operations/:sequence/assign', async (request, reply) => {
    const { id, sequence } = request.params as { id: string; sequence: string };
    const body = assignOperationSchema.parse(request.body);
    const workOrder = await assignOperationUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
      sequence: Number(sequence),
      karigarId: body.karigarId,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: workOrder };
  });

  app.post('/work-orders/:id/operations/:sequence/status', async (request) => {
    const { id, sequence } = request.params as { id: string; sequence: string };
    const body = operationStatusSchema.parse(request.body);
    const workOrder = await changeOperationStatusUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
      sequence: Number(sequence),
      to: body.to,
      actorId: actorIdFromRequest(request),
    });
    return { data: workOrder };
  });

  app.post('/work-orders/:id/cancel', async (request) => {
    const { id } = request.params as { id: string };
    const body = cancelSchema.parse(request.body);
    const workOrder = await cancelWorkOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
      reason: body.reason,
      actorId: actorIdFromRequest(request),
    });
    return { data: workOrder };
  });

  app.post('/work-orders/:id/job-tickets', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = createJobTicketSchema.parse(request.body);
    const jobTicket = await createJobTicketUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      code: body.code,
      workOrderId: id,
      karigarId: body.karigarId,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: jobTicket };
  });

  app.get('/job-tickets', async (request) => {
    const query = listJobTicketsQuerySchema.parse(request.query);
    const result = await listJobTickets(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.workOrderId === undefined ? {} : { workOrderId: query.workOrderId }),
      ...(query.karigarId === undefined ? {} : { karigarId: query.karigarId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result };
  });

  app.get('/job-tickets/:id', async (request) => {
    const { id } = request.params as { id: string };
    const jobTicket = await getJobTicket(deps, {
      organizationId: organizationIdFromRequest(request),
      jobTicketId: id,
    });
    return { data: jobTicket };
  });

  app.post('/job-tickets/:id/material-issue', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = materialIssueSchema.parse(request.body);
    const jobTicket = await issueMaterialUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      jobTicketId: id,
      materialId: body.materialId,
      description: body.description ?? null,
      quantity: body.quantity,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: jobTicket };
  });

  app.post('/job-tickets/:id/material-return', async (request) => {
    const { id } = request.params as { id: string };
    const body = materialReturnSchema.parse(request.body);
    const jobTicket = await returnMaterialUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      jobTicketId: id,
      lineId: body.lineId,
      quantity: body.quantity,
      actorId: actorIdFromRequest(request),
    });
    return { data: jobTicket };
  });

  app.post('/job-tickets/:id/material-transactions', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = recordMaterialTransactionSchema.parse(request.body);
    const transaction = await recordMaterialTransactionUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      jobTicketId: id,
      lineId: body.lineId,
      type: body.type,
      quantity: body.quantity,
      idempotencyKey: body.idempotencyKey,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: transaction };
  });

  app.post('/job-tickets/:id/close', async (request) => {
    const { id } = request.params as { id: string };
    const body = closeJobTicketSchema.parse(request.body);
    const jobTicket = await closeJobTicketUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      jobTicketId: id,
      reason: body.reason ?? null,
      actorId: actorIdFromRequest(request),
    });
    return { data: jobTicket };
  });

  app.post('/work-orders/:id/qc', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = recordQcSchema.parse(request.body);
    const qcRecord = await recordQcUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
      quantity: body.quantity,
      disposition: body.disposition,
      notes: body.notes ?? null,
      inspectedBy: body.inspectedBy,
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: qcRecord };
  });

  app.post('/work-orders/:id/finished-goods-receipt', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = postFinishedGoodsReceiptSchema.parse(request.body);
    const receipt = await postFinishedGoodsReceiptUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      workOrderId: id,
      qcRecordId: body.qcRecordId,
      idempotencyKey: body.idempotencyKey ?? null,
      postedBy: actorIdFromRequest(request),
      actorId: actorIdFromRequest(request),
    });
    reply.code(201);
    return { data: receipt };
  });
}
