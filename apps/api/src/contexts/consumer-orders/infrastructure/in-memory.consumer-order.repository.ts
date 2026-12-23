/** Consumer Orders — repository in-memory برای حالت بدون دیتابیس و تست‌ها. */

import type { ConsumerOrderRepository } from '../application/orders.js';
import type { ConsumerOrder } from '../domain/order.js';
import { OrderError } from '../domain/errors.js';

export class InMemoryConsumerOrderRepository implements ConsumerOrderRepository {
  private readonly orders = new Map<string, ConsumerOrder>();

  async create(order: ConsumerOrder): Promise<ConsumerOrder> {
    for (const existing of this.orders.values()) {
      if (existing.organizationId === order.organizationId && existing.number === order.number) {
        throw new OrderError('ORDER_NUMBER_DUPLICATE', 'شمارهٔ سفارش در این سازمان تکراری است.', 409);
      }
    }
    this.orders.set(order.id, order);
    return order;
  }

  async findById(organizationId: string, id: string): Promise<ConsumerOrder | null> {
    const order = this.orders.get(id);
    return order !== undefined && order.organizationId === organizationId ? order : null;
  }

  async listByConsumer(organizationId: string, consumerId: string): Promise<ConsumerOrder[]> {
    return [...this.orders.values()]
      .filter((order) => order.organizationId === organizationId && order.consumerId === consumerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async transition(
    organizationId: string,
    id: string,
    expectedFrom: readonly ConsumerOrder['status'][],
    next: ConsumerOrder,
  ): Promise<ConsumerOrder | null> {
    const current = this.orders.get(id);
    if (current === undefined || current.organizationId !== organizationId) return null;
    if (!expectedFrom.includes(current.status)) return null;
    this.orders.set(id, next);
    return next;
  }
}
