/**
 * Procurement context — لایه presentation (Fastify routes).
 *
 * هر route فقط ورودی HTTP را اعتبارسنجی می‌کند، use case را فراخوانی می‌کند
 * و پاسخ استاندارد {data} را برمی‌گرداند. خطاهای دامنه با کدهای پایدار
 * (RFQ_NOT_FOUND، INVALID_STATUS_TRANSITION و ...) به error handler سراسری
 * می‌رسند.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type {
  ChangeRequestRepository,
  Clock,
  IdGenerator,
  PurchaseOrderRepository,
  QuotationRepository,
  RfqRepository,
  SalesOrderRepository,
} from '../application/ports.js';
import { createRfqUseCase } from '../application/create-rfq.js';
import { submitRfqUseCase } from '../application/submit-rfq.js';
import { cancelRfqUseCase } from '../application/cancel-rfq.js';
import { getRfq } from '../application/get-rfq.js';
import { listRfqs } from '../application/list-rfqs.js';
import { issueQuotationUseCase } from '../application/issue-quotation.js';
import { acceptQuotationUseCase } from '../application/accept-quotation.js';
import { rejectQuotationUseCase } from '../application/reject-quotation.js';
import { getQuotation } from '../application/get-quotation.js';
import { listQuotations } from '../application/list-quotations.js';
import { createPurchaseOrderUseCase } from '../application/create-purchase-order.js';
import { submitPurchaseOrderUseCase } from '../application/submit-purchase-order.js';
import { transitionPurchaseOrderUseCase } from '../application/transition-purchase-order.js';
import { getPurchaseOrder } from '../application/get-purchase-order.js';
import { listPurchaseOrders } from '../application/list-purchase-orders.js';
import { createChangeRequestUseCase } from '../application/create-change-request.js';
import { decideChangeRequestUseCase } from '../application/decide-change-request.js';
import { listChangeRequests } from '../application/list-change-requests.js';
import { recordReceiptUseCase } from '../application/record-receipt.js';
import { recordReturnUseCase } from '../application/record-return.js';
import { getSalesOrder } from '../application/get-sales-order.js';
import { listSalesOrders } from '../application/list-sales-orders.js';
import { transitionSalesOrderUseCase } from '../application/transition-sales-order.js';
import { ProcurementError } from '../domain/errors.js';

/** وابستگی‌های routeهای procurement. */
export interface ProcurementRoutesDeps {
  rfqRepository: RfqRepository;
  quotationRepository: QuotationRepository;
  purchaseOrderRepository: PurchaseOrderRepository;
  changeRequestRepository: ChangeRequestRepository;
  salesOrderRepository: SalesOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** استخراج organizationId از هدر اعتبارسنجی tenant. */
function organizationIdFromRequest(request: { headers: Record<string, unknown> }): string {
  const header = request.headers['x-organization-id'];
  if (typeof header !== 'string' || header.length === 0) {
    throw new ProcurementError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return header;
}

/** الگوی مقدار اعشاری غیرمنفی. */
const decimalSchema = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/);

const rfqLineSchema = z.object({
  skuId: z.string().min(1),
  quantity: decimalSchema,
});

const createRfqSchema = z.object({
  code: z.string().min(1).max(50),
  sourceOrganizationId: z.string().min(1),
  requestedDeliveryDate: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  lines: z.array(rfqLineSchema).min(1),
});

const listRfqsQuerySchema = z.object({
  status: z.enum(['draft', 'submitted', 'closed', 'cancelled']).optional(),
  sourceOrganizationId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
});

const cancelRfqSchema = z.object({
  reason: z.string().min(1).max(2000),
});

const quotationLineSchema = z.object({
  skuId: z.string().min(1),
  quantity: decimalSchema,
  unitPriceRial: decimalSchema,
});

const issueQuotationSchema = z.object({
  code: z.string().min(1).max(50),
  validUntil: z.string().datetime().nullable().optional(),
  terms: z.string().max(2000).nullable().optional(),
  lines: z.array(quotationLineSchema).min(1),
});

const listQuotationsQuerySchema = z.object({
  status: z.enum(['draft', 'issued', 'accepted', 'rejected', 'expired']).optional(),
  rfqId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
});

const decideQuotationSchema = z.object({
  note: z.string().max(2000).nullable().optional(),
});

const createPurchaseOrderSchema = z.object({
  code: z.string().min(1).max(50),
  supplierOrganizationId: z.string().min(1),
  sourceQuotationId: z.string().min(1).nullable().optional(),
  expectedDeliveryDate: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  lines: z.array(quotationLineSchema).min(1).optional(),
});

const listPurchaseOrdersQuerySchema = z.object({
  status: z
    .enum([
      'draft',
      'submitted',
      'accepted',
      'in_progress',
      'fulfilled',
      'closed',
      'rejected',
      'cancelled',
    ])
    .optional(),
  supplierOrganizationId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
});

const transitionPurchaseOrderSchema = z.object({
  to: z.enum([
    'accepted',
    'in_progress',
    'fulfilled',
    'closed',
    'rejected',
    'cancelled',
  ]),
  reason: z.string().max(2000).nullable().optional(),
});

const recordReceiptSchema = z.object({
  lineId: z.string().min(1),
  quantity: decimalSchema,
  unitPriceRial: decimalSchema,
  receivedAt: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

const recordReturnSchema = z.object({
  receiptId: z.string().min(1),
  lineId: z.string().min(1),
  quantity: decimalSchema,
  unitPriceRial: decimalSchema,
  returnedAt: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

const createChangeRequestSchema = z.object({
  reason: z.string().min(1).max(2000),
  lines: z.array(quotationLineSchema).min(1),
});

const decideChangeRequestSchema = z.object({
  approve: z.boolean(),
  note: z.string().max(2000).nullable().optional(),
});

const listChangeRequestsQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  purchaseOrderId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
});

const listSalesOrdersQuerySchema = z.object({
  status: z
    .enum([
      'draft',
      'submitted',
      'accepted',
      'in_progress',
      'fulfilled',
      'closed',
      'rejected',
      'cancelled',
    ])
    .optional(),
  buyerOrganizationId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
});

const transitionSalesOrderSchema = z.object({
  to: z.enum([
    'accepted',
    'in_progress',
    'fulfilled',
    'closed',
    'rejected',
    'cancelled',
  ]),
  reason: z.string().max(2000).nullable().optional(),
});

function toDateOrNull(value: string | null | undefined): Date | null {
  return value === undefined || value === null ? null : new Date(value);
}

/** ثبت routeهای context procurement روی یک Fastify instance. */
export function registerProcurementRoutes(app: FastifyInstance, deps: ProcurementRoutesDeps): void {
  // ---- RFQ ----
  app.post('/rfqs', async (request, reply) => {
    const body = createRfqSchema.parse(request.body);
    const rfq = await createRfqUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      sourceOrganizationId: body.sourceOrganizationId,
      code: body.code,
      requestedDeliveryDate: toDateOrNull(body.requestedDeliveryDate),
      notes: body.notes ?? null,
      lines: body.lines,
    });
    reply.code(201);
    return { data: rfq };
  });

  app.get('/rfqs', async (request) => {
    const query = listRfqsQuerySchema.parse(request.query);
    const result = await listRfqs(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.sourceOrganizationId === undefined ? {} : { sourceOrganizationId: query.sourceOrganizationId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.get('/rfqs/:id', async (request) => {
    const { id } = request.params as { id: string };
    const rfq = await getRfq(deps, {
      organizationId: organizationIdFromRequest(request),
      rfqId: id,
    });
    return { data: rfq };
  });

  app.post('/rfqs/:id/submit', async (request) => {
    const { id } = request.params as { id: string };
    const rfq = await submitRfqUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      rfqId: id,
    });
    return { data: rfq };
  });

  app.post('/rfqs/:id/cancel', async (request) => {
    const { id } = request.params as { id: string };
    const body = cancelRfqSchema.parse(request.body);
    const rfq = await cancelRfqUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      rfqId: id,
      reason: body.reason,
    });
    return { data: rfq };
  });

  // ---- Quotation ----
  app.post('/rfqs/:rfqId/quotations', async (request, reply) => {
    const { rfqId } = request.params as { rfqId: string };
    const body = issueQuotationSchema.parse(request.body);
    const quotation = await issueQuotationUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      rfqId,
      code: body.code,
      validUntil: toDateOrNull(body.validUntil),
      terms: body.terms ?? null,
      lines: body.lines,
    });
    reply.code(201);
    return { data: quotation };
  });

  app.get('/quotations', async (request) => {
    const query = listQuotationsQuerySchema.parse(request.query);
    const result = await listQuotations(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.rfqId === undefined ? {} : { rfqId: query.rfqId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.get('/quotations/:id', async (request) => {
    const { id } = request.params as { id: string };
    const quotation = await getQuotation(deps, {
      organizationId: organizationIdFromRequest(request),
      quotationId: id,
    });
    return { data: quotation };
  });

  app.post('/quotations/:id/accept', async (request) => {
    const { id } = request.params as { id: string };
    const body = decideQuotationSchema.parse(request.body ?? {});
    const quotation = await acceptQuotationUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      quotationId: id,
      note: body.note ?? null,
    });
    return { data: quotation };
  });

  app.post('/quotations/:id/reject', async (request) => {
    const { id } = request.params as { id: string };
    const body = decideQuotationSchema.parse(request.body ?? {});
    const quotation = await rejectQuotationUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      quotationId: id,
      note: body.note ?? null,
    });
    return { data: quotation };
  });

  // ---- PurchaseOrder ----
  app.post('/purchase-orders', async (request, reply) => {
    const body = createPurchaseOrderSchema.parse(request.body);
    const order = await createPurchaseOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      supplierOrganizationId: body.supplierOrganizationId,
      code: body.code,
      sourceQuotationId: body.sourceQuotationId ?? null,
      expectedDeliveryDate: toDateOrNull(body.expectedDeliveryDate),
      notes: body.notes ?? null,
      lines: body.lines ?? [],
    });
    reply.code(201);
    return { data: order };
  });

  app.get('/purchase-orders', async (request) => {
    const query = listPurchaseOrdersQuerySchema.parse(request.query);
    const result = await listPurchaseOrders(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.supplierOrganizationId === undefined ? {} : { supplierOrganizationId: query.supplierOrganizationId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.get('/purchase-orders/:id', async (request) => {
    const { id } = request.params as { id: string };
    const order = await getPurchaseOrder(deps, {
      organizationId: organizationIdFromRequest(request),
      purchaseOrderId: id,
    });
    return { data: order };
  });

  app.post('/purchase-orders/:id/submit', async (request) => {
    const { id } = request.params as { id: string };
    const order = await submitPurchaseOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      purchaseOrderId: id,
    });
    return { data: order };
  });

  app.post('/purchase-orders/:id/status', async (request) => {
    const { id } = request.params as { id: string };
    const body = transitionPurchaseOrderSchema.parse(request.body);
    const order = await transitionPurchaseOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      purchaseOrderId: id,
      to: body.to,
      reason: body.reason ?? null,
    });
    return { data: order };
  });

  app.post('/purchase-orders/:id/receipts', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = recordReceiptSchema.parse(request.body);
    const order = await recordReceiptUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      purchaseOrderId: id,
      lineId: body.lineId,
      quantity: body.quantity,
      unitPriceRial: body.unitPriceRial,
      receivedAt: toDateOrNull(body.receivedAt),
      notes: body.notes ?? null,
    });
    reply.code(201);
    return { data: order };
  });

  app.post('/purchase-orders/:id/returns', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = recordReturnSchema.parse(request.body);
    const order = await recordReturnUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      purchaseOrderId: id,
      receiptId: body.receiptId,
      lineId: body.lineId,
      quantity: body.quantity,
      unitPriceRial: body.unitPriceRial,
      returnedAt: toDateOrNull(body.returnedAt),
      notes: body.notes ?? null,
    });
    reply.code(201);
    return { data: order };
  });

  // ---- ChangeRequest ----
  app.post('/purchase-orders/:purchaseOrderId/change-requests', async (request, reply) => {
    const { purchaseOrderId } = request.params as { purchaseOrderId: string };
    const body = createChangeRequestSchema.parse(request.body);
    const changeRequest = await createChangeRequestUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      purchaseOrderId,
      reason: body.reason,
      lines: body.lines,
    });
    reply.code(201);
    return { data: changeRequest };
  });

  app.get('/change-requests', async (request) => {
    const query = listChangeRequestsQuerySchema.parse(request.query);
    const result = await listChangeRequests(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.purchaseOrderId === undefined ? {} : { purchaseOrderId: query.purchaseOrderId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.post('/change-requests/:id/decide', async (request) => {
    const { id } = request.params as { id: string };
    const body = decideChangeRequestSchema.parse(request.body);
    const result = await decideChangeRequestUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      changeRequestId: id,
      approve: body.approve,
      note: body.note ?? null,
    });
    return { data: result };
  });

  // ---- SalesOrder (دفتر مستقل فروشنده) ----
  app.get('/sales-orders', async (request) => {
    const query = listSalesOrdersQuerySchema.parse(request.query);
    const result = await listSalesOrders(deps, {
      organizationId: organizationIdFromRequest(request),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.buyerOrganizationId === undefined ? {} : { buyerOrganizationId: query.buyerOrganizationId }),
      ...(query.limit === undefined ? {} : { limit: query.limit }),
      ...(query.offset === undefined ? {} : { offset: query.offset }),
    });
    return { data: result.items, total: result.total };
  });

  app.get('/sales-orders/:id', async (request) => {
    const { id } = request.params as { id: string };
    const order = await getSalesOrder(deps, {
      organizationId: organizationIdFromRequest(request),
      salesOrderId: id,
    });
    return { data: order };
  });

  app.post('/sales-orders/:id/status', async (request) => {
    const { id } = request.params as { id: string };
    const body = transitionSalesOrderSchema.parse(request.body);
    const order = await transitionSalesOrderUseCase(deps, {
      organizationId: organizationIdFromRequest(request),
      salesOrderId: id,
      to: body.to,
      reason: body.reason ?? null,
    });
    return { data: order };
  });
}
