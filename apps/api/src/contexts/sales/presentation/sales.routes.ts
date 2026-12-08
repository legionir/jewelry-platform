/**
 * Sales context — لایه presentation (Fastify routes).
 *
 * دفتر فروشنده: ثبت محموله (ارسال جزئی/کامل)، انتقال وضعیت، مرجوعی متصل به
 * محموله. قیمت‌ها snapshot؛ سند اولیه immutable.
 */

import type { FastifyInstance } from 'fastify';
import type { Clock, IdGenerator, ReturnRepository, ShipmentRepository } from '../application/ports.js';
import { listShipments, transitionShipmentUseCase } from '../application/queries.js';
import { getShipment, recordShipmentUseCase } from '../application/record-shipment.js';
import { recordSalesReturnUseCase } from '../application/record-sales-return.js';
import { SalesError } from '../domain/errors.js';
import {
  listShipmentsQuerySchema,
  recordReturnSchema,
  recordShipmentSchema,
  transitionShipmentSchema,
} from './sales.schemas.js';

/** وابستگی‌های routeهای فروش. */
export interface SalesRoutesDeps {
  shipmentRepository: ShipmentRepository;
  returnRepository: ReturnRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

function organizationIdFromRequest(request: { headers: Record<string, unknown> }): string {
  const header = request.headers['x-organization-id'];
  if (typeof header !== 'string' || header.length === 0) {
    throw new SalesError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return header;
}

/** ثبت routeهای فروش. */
export function registerSalesRoutes(app: FastifyInstance, deps: SalesRoutesDeps): void {
  app.post('/sales/shipments', async (request, reply) => {
    const body = recordShipmentSchema.parse(request.body);
    const shipment = await recordShipmentUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      buyerOrganizationId: body.buyerOrganizationId,
      salesOrderId: body.salesOrderId,
      sourcePurchaseOrderId: body.sourcePurchaseOrderId,
      code: body.code,
      lines: body.lines,
    });
    reply.code(201);
    return { data: shipment };
  });

  app.get('/sales/shipments', async (request) => {
    const query = listShipmentsQuerySchema.parse(request.query);
    const result = await listShipments(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.buyerOrganizationId === undefined ? {} : { buyerOrganizationId: query.buyerOrganizationId }),
      ...(query.salesOrderId === undefined ? {} : { salesOrderId: query.salesOrderId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.get('/sales/shipments/:id', async (request) => {
    const { id } = request.params as { id: string };
    const found = await getShipment(deps, {
      organizationId: organizationIdFromRequest(request),
      shipmentId: id,
    });
    return { data: found };
  });

  app.post('/sales/shipments/:id/transition', async (request) => {
    const { id } = request.params as { id: string };
    const body = transitionShipmentSchema.parse(request.body);
    const updated = await transitionShipmentUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      shipmentId: id,
      to: body.to,
      reason: body.reason ?? null,
    });
    return { data: updated };
  });

  app.post('/sales/shipments/:id/returns', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = recordReturnSchema.parse(request.body);
    const ret = await recordSalesReturnUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      shipmentId: id,
      code: body.code,
      lines: body.lines,
      reason: body.reason,
    });
    reply.code(201);
    return { data: ret };
  });

  app.get('/sales/shipments/:id/returns', async (request) => {
    const { id } = request.params as { id: string };
    const org = organizationIdFromRequest(request);
    const items = await deps.returnRepository.listByShipment(org, id);
    return { data: items, total: items.length };
  });
}
