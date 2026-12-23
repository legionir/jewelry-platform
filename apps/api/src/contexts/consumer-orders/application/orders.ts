/**
 * Consumer Orders context — use caseها.
 *
 * همهٔ گذارهای وضعیت از repository با «به‌روزرسانی شرطی» (status فعلی در
 * WHERE) عبور می‌کنند تا دو درخواست هم‌زمان نتوانند یک سفارش را دو بار
 * پرداخت/تحویل کنند. هر گذار یک رویداد outbox هم منتشر می‌کند.
 */

import { createOutboxMessage } from '../../outbox/domain/outbox-message.js';
import type { OutboxRepository } from '../../outbox/application/ports.js';
import {
  cancelOrder as cancelDomain,
  confirmFulfilled as fulfillDomain,
  markPaid as payDomain,
  placeOrder as placeDomain,
} from '../domain/order.js';
import type { ConsumerOrder, OrderItemInput, OrderPaymentMethod } from '../domain/order.js';
import { OrderError } from '../domain/errors.js';

/** پورت ماندگاری سفارش‌ها. */
export interface ConsumerOrderRepository {
  create(order: ConsumerOrder): Promise<ConsumerOrder>;
  findById(organizationId: string, id: string): Promise<ConsumerOrder | null>;
  listByConsumer(organizationId: string, consumerId: string): Promise<ConsumerOrder[]>;
  /** به‌روزرسانی اتمیک فقط اگر وضعیت فعلی در `expectedFrom` باشد؛ در غیر این صورت null. */
  transition(
    organizationId: string,
    id: string,
    expectedFrom: readonly ConsumerOrder['status'][],
    next: ConsumerOrder,
  ): Promise<ConsumerOrder | null>;
}

export interface ConsumerOrderDeps {
  orders: ConsumerOrderRepository;
  outbox: OutboxRepository;
  clock: { now(): Date };
  idGenerator: { generate(): string };
}

async function emit(
  deps: ConsumerOrderDeps,
  order: ConsumerOrder,
  eventType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await deps.outbox.create(
    createOutboxMessage({
      id: deps.idGenerator.generate(),
      organizationId: order.organizationId,
      topic: 'consumer-orders',
      eventType,
      schemaVersion: 1,
      payload: { orderId: order.id, number: order.number, status: order.status, ...payload },
      occurredAt: deps.clock.now(),
      actorId: order.consumerId,
      correlationId: order.id,
      aggregateVersion: 1,
    }),
  );
}

/** ثبت سفارش جدید. */
export async function placeConsumerOrderUseCase(
  deps: ConsumerOrderDeps,
  input: {
    organizationId: string;
    consumerId: string;
    sellerOrgId: string;
    number?: string;
    items: readonly OrderItemInput[];
    note?: string;
  },
): Promise<ConsumerOrder> {
  const id = deps.idGenerator.generate();
  const number = input.number?.trim() ?? `CO-${id.slice(0, 8)}`;
  const order = placeDomain({
    id,
    organizationId: input.organizationId,
    consumerId: input.consumerId,
    number,
    sellerOrgId: input.sellerOrgId,
    items: input.items,
    ...(input.note !== undefined ? { note: input.note } : {}),
    createdAt: deps.clock.now().toISOString(),
  });
  await deps.orders.create(order);
  await emit(deps, order, 'consumer_order.placed', { totalRial: order.totalRial, sellerOrgId: order.sellerOrgId });
  return order;
}

/** فهرست سفارش‌های مصرف‌کنندهٔ جاری در سازمان. */
export async function listConsumerOrdersUseCase(
  deps: Pick<ConsumerOrderDeps, 'orders'>,
  input: { organizationId: string; consumerId: string },
): Promise<ConsumerOrder[]> {
  return deps.orders.listByConsumer(input.organizationId, input.consumerId);
}

/** خواندن یک سفارش متعلق به همان مصرف‌کننده. */
export async function getConsumerOrderUseCase(
  deps: Pick<ConsumerOrderDeps, 'orders'>,
  input: { organizationId: string; consumerId: string; orderId: string },
): Promise<ConsumerOrder> {
  const order = await deps.orders.findById(input.organizationId, input.orderId);
  if (order === null || order.consumerId !== input.consumerId) {
    throw new OrderError('ORDER_NOT_FOUND', 'سفارش یافت نشد.', 404);
  }
  return order;
}

export interface PayConsumerOrderResult {
  order: ConsumerOrder;
  replayed: boolean;
}

/** پرداخت سفارش؛ تکرار با همان paymentRef idempotent است. */
export async function payConsumerOrderUseCase(
  deps: ConsumerOrderDeps,
  input: { organizationId: string; consumerId: string; orderId: string; method: string; paymentRef?: string },
): Promise<PayConsumerOrderResult> {
  const current = await getConsumerOrderUseCase(deps, input);
  if (current.status === 'paid' || current.status === 'fulfilled') {
    const same =
      input.method === current.paymentMethod &&
      (input.method === 'wallet' || (input.paymentRef?.trim() ?? '') === current.paymentRef);
    if (same) return { order: current, replayed: true };
    throw new OrderError('ORDER_ALREADY_PAID', 'این سفارش قبلاً با پرداخت دیگری ثبت شده است.', 409);
  }
  const next = payDomain(current, {
    method: input.method,
    ...(input.paymentRef !== undefined ? { paymentRef: input.paymentRef } : {}),
    paidAt: deps.clock.now().toISOString(),
  });
  const updated = await deps.orders.transition(input.organizationId, current.id, ['pending_payment'], next);
  if (updated === null) {
    // درخواست هم‌زمان دیگری وضعیت را جلو برده است؛ فقط همان پرداخت را replay می‌کنیم.
    const reread = await getConsumerOrderUseCase(deps, input);
    if (
      (reread.status === 'paid' || reread.status === 'fulfilled') &&
      reread.paymentMethod === next.paymentMethod &&
      reread.paymentRef === next.paymentRef
    ) {
      return { order: reread, replayed: true };
    }
    throw new OrderError('ORDER_CONCURRENT_UPDATE', 'وضعیت سفارش هم‌زمان تغییر کرد؛ دوباره تلاش کنید.', 409);
  }
  await emit(deps, updated, 'consumer_order.paid', {
    totalRial: updated.totalRial,
    method: updated.paymentMethod,
  });
  return { order: updated, replayed: false };
}

/** تأیید دریافت کالا توسط مصرف‌کننده. */
export async function fulfillConsumerOrderUseCase(
  deps: ConsumerOrderDeps,
  input: { organizationId: string; consumerId: string; orderId: string },
): Promise<ConsumerOrder> {
  const current = await getConsumerOrderUseCase(deps, input);
  if (current.status === 'fulfilled') return current; // idempotent
  const next = fulfillDomain(current, deps.clock.now().toISOString());
  const updated = await deps.orders.transition(input.organizationId, current.id, ['paid'], next);
  if (updated === null) {
    const reread = await getConsumerOrderUseCase(deps, input);
    if (reread.status === 'fulfilled') return reread;
    throw new OrderError('ORDER_CONCURRENT_UPDATE', 'وضعیت سفارش هم‌زمان تغییر کرد؛ دوباره تلاش کنید.', 409);
  }
  await emit(deps, updated, 'consumer_order.fulfilled', {});
  return updated;
}

/** لغو سفارش پرداخت‌نشده. */
export async function cancelConsumerOrderUseCase(
  deps: ConsumerOrderDeps,
  input: { organizationId: string; consumerId: string; orderId: string; reason?: string },
): Promise<ConsumerOrder> {
  const current = await getConsumerOrderUseCase(deps, input);
  if (current.status === 'cancelled') return current; // idempotent
  const next = cancelDomain(current, input.reason, deps.clock.now().toISOString());
  const updated = await deps.orders.transition(input.organizationId, current.id, ['pending_payment'], next);
  if (updated === null) {
    const reread = await getConsumerOrderUseCase(deps, input);
    if (reread.status === 'cancelled') return reread;
    throw new OrderError('ORDER_CONCURRENT_UPDATE', 'وضعیت سفارش هم‌زمان تغییر کرد؛ دوباره تلاش کنید.', 409);
  }
  await emit(deps, updated, 'consumer_order.cancelled', { reason: updated.cancelReason });
  return updated;
}

export type { OrderPaymentMethod };
