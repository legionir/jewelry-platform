/**
 * Keifi context — routeهای Fastify.
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 *
 * احراز هویت: شناسه کاربر جاری از هدر `x-user-id` و سازمان از هدر
 * `x-organization-id` خوانده می‌شود (در فاز P3.10 با auth guard واقعی جایگزین
 * می‌شود).
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createTradeTemplateUseCase } from '../application/create-trade-template.js';
import { createTradeUseCase } from '../application/create-trade.js';
import {
  createDeliveryUseCase,
  confirmDeliveryUseCase,
} from '../application/delivery-flow.js';
import { confirmTradeUseCase } from '../application/confirm-trade.js';
import { createPosTransactionUseCase } from '../application/pos-transactions.js';
import {
  createRepairOrderUseCase,
  transitionRepairOrderUseCase,
} from '../application/repair-orders.js';
import {
  TenantRequiredError,
} from '../domain/errors.js';
import { PosTransactionType } from '../domain/pos.js';
import { RepairOrderStatus } from '../domain/repair.js';
import type {
  TradeTemplateRepository,
  TradeRepository,
  DeliveryRepository,
  PosTransactionRepository,
  RepairOrderRepository,
  Clock,
  IdGenerator,
} from '../application/ports.js';

/** schema بدنه POST /trade-templates. */
const templateCreateBodySchema = z.object({
  code: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  fields: z
    .array(
      z.object({
        name: z.string().min(1).max(64),
        type: z.enum(['text', 'number', 'money', 'weight', 'fineness', 'date', 'boolean']),
        required: z.boolean(),
      }),
    )
    .default([]),
  active: z.boolean().default(true),
});

/** schema بدنه POST /trades. */
const tradeCreateBodySchema = z.object({
  template_id: z.string().min(1),
  title: z.string().min(1).max(200),
  declared_weight_g: z.string().regex(/^\d+(\.\d{1,4})?$/, 'وزن باید decimal مثبت باشد.'),
  declared_fineness: z.number().int().min(1).max(1000),
  counterparty_user_id: z.string().min(1).optional().nullable(),
});

/** schema بدنه POST /trades/:id/deliveries. */
const deliveryCreateBodySchema = z.object({
  weight_g: z.string().regex(/^\d+(\.\d{1,4})?$/, 'وزن باید decimal مثبت باشد.'),
  fineness: z.number().int().min(1).max(1000),
});

/** schema بدنه POST /deliveries/:id/confirm. */
const deliveryConfirmBodySchema = z.object({
  confirmed_by_user_id: z.string().min(1),
});

/** schema بدنه POST /trades/:id/confirm. */
const tradeConfirmBodySchema = z.object({
  confirmed_by_user_id: z.string().min(1),
});

/** schema بدنه POST /pos/transactions. */
const posCreateBodySchema = z.object({
  type: z.enum(['sale', 'return', 'conversion']),
  total_amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'مبلغ باید decimal مثبت باشد.'),
  rate_snapshot: z.string().regex(/^\d+(\.\d{1,4})?$/, 'نرخ باید decimal مثبت باشد.'),
  reference_document_id: z.string().min(1).optional().nullable(),
  items: z
    .array(
      z.object({
        sku_id: z.string().min(1),
        weight_g: z.string().regex(/^\d+(\.\d{1,4})?$/),
        fineness: z.number().int().min(1).max(1000),
        quantity: z.number().int().min(1),
        unit_amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
      }),
    )
    .default([]),
});

/** schema بدنه POST /repair-orders. */
const repairCreateBodySchema = z.object({
  kind: z.enum(['repair', 'custom']),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).default(''),
  weight_g: z.string().regex(/^\d+(\.\d{1,4})?$/),
  fineness: z.number().int().min(1).max(1000),
  estimated_cost: z.string().regex(/^\d+(\.\d{1,2})?$/),
  customer_id: z.string().min(1),
});

/** schema بدنه POST /repair-orders/:id/transition. */
const repairTransitionBodySchema = z.object({
  to: z.enum(['received', 'in_progress', 'ready', 'delivered', 'cancelled']),
});

/** وابستگی‌های routeهای keifi. */
export interface KeifiRoutesDeps {
  templateRepository: TradeTemplateRepository;
  tradeRepository: TradeRepository;
  deliveryRepository: DeliveryRepository;
  posTransactionRepository: PosTransactionRepository;
  repairOrderRepository: RepairOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** خواندن شناسه سازمان از هدر tenant. */
/** صفحه‌بندی فهرست‌های keifi (limit پیش‌فرض ۵۰، سقف ۲۰۰). */
const listKeifiQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

function requireOrganizationId(request: {
  headers: Record<string, unknown>;
}): string {
  const raw = request.headers['x-organization-id'];
  const value = typeof raw === 'string' ? raw : undefined;
  if (!value) {
    throw new TenantRequiredError();
  }
  return value;
}

/** خواندن شناسه کاربر جاری: اولویت با کاربر احرازشده از توکن، سپس هدر (تست). */
function requireUserId(request: {
  user?: { id: string } | null;
  headers: Record<string, unknown>;
}): string {
  const value =
    request.user !== undefined
      ? (request.user?.id ?? '')
      : typeof request.headers['x-user-id'] === 'string'
        ? (request.headers['x-user-id'] as string)
        : undefined;
  if (!value) {
    const error = new Error('هدر x-user-id الزامی است.') as Error & { statusCode: number };
    error.statusCode = 401;
    (error as unknown as { code: string }).code = 'USER_REQUIRED';
    throw error;
  }
  return value;
}

/** ثبت Routeهای زمینه keifi. */
export function registerKeifiRoutes(app: FastifyInstance, deps: KeifiRoutesDeps): void {
  // ---- قالب معامله -------------------------------------------------------
  app.post('/api/v1/keifi/trade-templates', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = templateCreateBodySchema.parse(request.body);
    const result = await createTradeTemplateUseCase(
      {
        templateRepository: deps.templateRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId,
        code: body.code,
        title: body.title,
        fields: body.fields,
        active: body.active,
      },
    );
    return reply.status(201).send({ template: result.template });
  });

  app.get('/api/v1/keifi/trade-templates', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const page = await deps.templateRepository.listByOrganization(organizationId, listKeifiQuery.parse(request.query));
    return reply.send(page);
  });

  // ---- معامله ------------------------------------------------------------
  app.post('/api/v1/keifi/trades', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const createdByUserId = requireUserId(request);
    const body = tradeCreateBodySchema.parse(request.body);
    const result = await createTradeUseCase(
      {
        tradeRepository: deps.tradeRepository,
        templateRepository: deps.templateRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId,
        templateId: body.template_id,
        title: body.title,
        declaredWeightG: body.declared_weight_g,
        declaredFineness: body.declared_fineness,
        createdByUserId,
        counterpartyUserId: body.counterparty_user_id ?? null,
      },
    );
    return reply.status(201).send({ trade: result.trade });
  });

  app.get('/api/v1/keifi/trades', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const page = await deps.tradeRepository.listByOrganization(organizationId, listKeifiQuery.parse(request.query));
    return reply.send(page);
  });

  app.post('/api/v1/keifi/trades/:id/confirm', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const { id } = request.params as { id: string };
    const body = tradeConfirmBodySchema.parse(request.body);
    const result = await confirmTradeUseCase(
      { tradeRepository: deps.tradeRepository },
      { organizationId, tradeId: id, confirmedByUserId: body.confirmed_by_user_id },
    );
    return reply.send({ trade: result.trade });
  });

  // ---- تحویل -------------------------------------------------------------
  app.post('/api/v1/keifi/trades/:id/deliveries', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const deliveredByUserId = requireUserId(request);
    const { id } = request.params as { id: string };
    const body = deliveryCreateBodySchema.parse(request.body);
    const result = await createDeliveryUseCase(
      {
        deliveryRepository: deps.deliveryRepository,
        tradeRepository: deps.tradeRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId,
        tradeId: id,
        weightG: body.weight_g,
        fineness: body.fineness,
        deliveredByUserId,
      },
    );
    return reply.status(201).send({ delivery: result.delivery, trade_status: result.tradeStatus });
  });

  app.post('/api/v1/keifi/deliveries/:id/confirm', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = deliveryConfirmBodySchema.parse(request.body);
    const { id } = request.params as { id: string };
    const result = await confirmDeliveryUseCase(
      {
        deliveryRepository: deps.deliveryRepository,
        tradeRepository: deps.tradeRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      { organizationId, deliveryId: id, confirmedByUserId: body.confirmed_by_user_id },
    );
    return reply.send({ delivery: result.delivery, trade_status: result.tradeStatus });
  });

  // ---- POS ---------------------------------------------------------------
  app.post('/api/v1/keifi/pos/transactions', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const createdByUserId = requireUserId(request);
    const body = posCreateBodySchema.parse(request.body);
    const result = await createPosTransactionUseCase(
      {
        posTransactionRepository: deps.posTransactionRepository,
        tradeRepository: deps.tradeRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId,
        type: body.type as PosTransactionType,
        totalAmount: body.total_amount,
        rateSnapshot: body.rate_snapshot,
        referenceDocumentId: body.reference_document_id ?? null,
        items: body.items.map((item) => ({
          skuId: item.sku_id,
          weightG: item.weight_g,
          fineness: item.fineness,
          quantity: item.quantity,
          unitAmount: item.unit_amount,
        })),
        createdByUserId,
      },
    );
    return reply.status(201).send({ transaction: result.transaction });
  });

  app.get('/api/v1/keifi/pos/transactions', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const page = await deps.posTransactionRepository.listByOrganization(organizationId, listKeifiQuery.parse(request.query));
    return reply.send(page);
  });

  // ---- تعمیر/سفارشی ------------------------------------------------------
  app.post('/api/v1/keifi/repair-orders', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = repairCreateBodySchema.parse(request.body);
    const result = await createRepairOrderUseCase(
      {
        repairOrderRepository: deps.repairOrderRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId,
        kind: body.kind,
        title: body.title,
        description: body.description,
        weightG: body.weight_g,
        fineness: body.fineness,
        estimatedCost: body.estimated_cost,
        customerId: body.customer_id,
      },
    );
    return reply.status(201).send({ order: result.order });
  });

  app.get('/api/v1/keifi/repair-orders', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const page = await deps.repairOrderRepository.listByOrganization(organizationId, listKeifiQuery.parse(request.query));
    return reply.send(page);
  });

  app.post('/api/v1/keifi/repair-orders/:id/transition', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = repairTransitionBodySchema.parse(request.body);
    const { id } = request.params as { id: string };
    const result = await transitionRepairOrderUseCase(
      {
        repairOrderRepository: deps.repairOrderRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      { organizationId, orderId: id, to: body.to as RepairOrderStatus },
    );
    return reply.send({ order: result.order });
  });
}
