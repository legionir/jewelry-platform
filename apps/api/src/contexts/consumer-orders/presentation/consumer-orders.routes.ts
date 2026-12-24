/**
 * Consumer Orders routes — ثبت سفارش، پرداخت، لغو، تأیید دریافت و رهگیری.
 *
 * هویت مصرف‌کننده فقط از توکن احرازشدهٔ JWT (`request.user`) گرفته می‌شود؛
 * هدر `x-organization-id` سازمان خریدار است و عضویت فعال آن توسط hook
 * کنترل دسترسی بررسی شده است. مصرف‌کننده هرگز سفارش دیگری را نمی‌بیند.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { OrderError } from '../domain/errors.js';
import type { ConsumerOrderDeps } from '../application/orders.js';
import {
  cancelConsumerOrderUseCase,
  createConsumerOrderPaymentIntentUseCase,
  fulfillConsumerOrderUseCase,
  getConsumerOrderUseCase,
  listConsumerOrdersUseCase,
  payConsumerOrderUseCase,
  placeConsumerOrderUseCase,
} from '../application/orders.js';

const ID = z.string().min(1).max(128);
const AMOUNT_RE = /^(?:0|[1-9]\d*)$/;

const placeSchema = z.object({
  sellerOrgId: ID,
  number: z.string().min(1).max(64).optional(),
  note: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        skuId: ID.optional(),
        name: z.string().min(1).max(200),
        unitPriceRial: z.string().regex(AMOUNT_RE, 'قیمت واحد باید عدد صحیح ریالی باشد.'),
        quantity: z.coerce.number().int().min(1).max(10_000),
      }),
    )
    .min(1)
    .max(100),
});

const paySchema = z.object({
  method: z.enum(['gateway']),
  paymentRef: z.string().min(1).max(128).optional(),
});

const cancelSchema = z.object({ reason: z.string().max(500).optional() });

function orgOf(request: FastifyRequest): string {
  const raw = request.headers['x-organization-id'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new OrderError('ORGANIZATION_ID_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return value.trim();
}

function consumerOf(request: FastifyRequest): string {
  const id = request.user?.id;
  if (typeof id !== 'string' || id.length === 0) {
    throw new OrderError('UNAUTHENTICATED', 'برای سفارش‌گذاری باید وارد حساب شوید.', 401);
  }
  return id;
}

function handle(error: unknown, reply: FastifyReply): unknown {
  if (error instanceof OrderError) {
    reply.code(error.status);
    return { error: { code: error.code, message: error.message } };
  }
  throw error;
}

function invalid(reply: FastifyReply): { error: { code: string; message: string } } {
  reply.code(400);
  return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
}

export function registerConsumerOrdersRoutes(app: FastifyInstance, deps: ConsumerOrderDeps): void {
  app.post('/consumer-orders', async (request, reply) => {
    const parsed = placeSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const order = await placeConsumerOrderUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
        sellerOrgId: parsed.data.sellerOrgId,
        ...(parsed.data.number !== undefined ? { number: parsed.data.number } : {}),
        ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
        items: parsed.data.items.map((item) => ({
          name: item.name,
          unitPriceRial: item.unitPriceRial,
          quantity: item.quantity,
          ...(item.skuId !== undefined ? { skuId: item.skuId } : {}),
        })),
      });
      reply.code(201);
      return { data: order };
    } catch (error) {
      return handle(error, reply);
    }
  });

  app.get('/consumer-orders', async (request, reply) => {
    try {
      const orders = await listConsumerOrdersUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
      });
      return { data: orders };
    } catch (error) {
      return handle(error, reply);
    }
  });

  app.get<{ Params: { id: string } }>('/consumer-orders/:id', async (request, reply) => {
    try {
      const order = await getConsumerOrderUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
        orderId: request.params.id,
      });
      return { data: order };
    } catch (error) {
      return handle(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/consumer-orders/:id/payment-intent', async (request, reply) => {
    try {
      const intent = await createConsumerOrderPaymentIntentUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
        orderId: request.params.id,
      });
      reply.code(201);
      return { data: intent };
    } catch (error) {
      return handle(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/consumer-orders/:id/pay', async (request, reply) => {
    const parsed = paySchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const result = await payConsumerOrderUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
        orderId: request.params.id,
        method: parsed.data.method,
        ...(parsed.data.paymentRef !== undefined ? { paymentRef: parsed.data.paymentRef } : {}),
      });
      return { data: result };
    } catch (error) {
      return handle(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/consumer-orders/:id/fulfill', async (request, reply) => {
    try {
      const order = await fulfillConsumerOrderUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
        orderId: request.params.id,
      });
      return { data: order };
    } catch (error) {
      return handle(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/consumer-orders/:id/cancel', async (request, reply) => {
    const parsed = cancelSchema.safeParse(request.body ?? {});
    if (!parsed.success) return invalid(reply);
    try {
      const order = await cancelConsumerOrderUseCase(deps, {
        organizationId: orgOf(request),
        consumerId: consumerOf(request),
        orderId: request.params.id,
        ...(parsed.data.reason !== undefined ? { reason: parsed.data.reason } : {}),
      });
      return { data: order };
    } catch (error) {
      return handle(error, reply);
    }
  });
}
