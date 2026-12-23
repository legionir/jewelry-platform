/**
 * Keifi context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { TradeTemplate } from '../domain/trade-template.js';
import type { Trade } from '../domain/trade.js';
import type { Delivery } from '../domain/delivery.js';
import type { PosTransaction } from '../domain/pos.js';
import type { RepairOrder } from '../domain/repair.js';
import type {
  KeifiListOptions,
  KeifiPage,
  TradeTemplateRepository,
  TradeRepository,
  DeliveryRepository,
  PosTransactionRepository,
  RepairOrderRepository,
} from '../application/ports.js';
import { paginateKeifi } from '../application/pagination.js';

/** repository قالب معامله در حافظه. */
export class InMemoryTradeTemplateRepository implements TradeTemplateRepository {
  private readonly templates = new Map<string, TradeTemplate>();

  async create(template: TradeTemplate): Promise<TradeTemplate> {
    this.templates.set(template.id, template);
    return template;
  }

  async findById(id: string): Promise<TradeTemplate | null> {
    return this.templates.get(id) ?? null;
  }

  async findByCode(organizationId: string, code: string): Promise<TradeTemplate | null> {
    for (const template of this.templates.values()) {
      if (template.organizationId === organizationId && template.code === code) {
        return template;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<TradeTemplate>> {
    return paginateKeifi(
      Array.from(this.templates.values()).filter((t) => t.organizationId === organizationId),
      options,
    );
  }

  async update(template: TradeTemplate): Promise<TradeTemplate> {
    this.templates.set(template.id, template);
    return template;
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.templates.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.templates.clear();
    for (const item of items as TradeTemplate[]) {
      this.templates.set(item.id, item);
    }
  }
}

/** repository معامله در حافظه. */
export class InMemoryTradeRepository implements TradeRepository {
  private readonly trades = new Map<string, Trade>();

  async create(trade: Trade): Promise<Trade> {
    this.trades.set(trade.id, trade);
    return trade;
  }

  async findById(id: string): Promise<Trade | null> {
    return this.trades.get(id) ?? null;
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<Trade>> {
    return paginateKeifi(
      Array.from(this.trades.values()).filter((t) => t.organizationId === organizationId),
      options,
    );
  }

  async update(trade: Trade): Promise<Trade> {
    this.trades.set(trade.id, trade);
    return trade;
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.trades.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.trades.clear();
    for (const item of items as Trade[]) {
      this.trades.set(item.id, item);
    }
  }
}

/** repository تحویل در حافظه. */
export class InMemoryDeliveryRepository implements DeliveryRepository {
  private readonly deliveries = new Map<string, Delivery>();

  async create(delivery: Delivery): Promise<Delivery> {
    this.deliveries.set(delivery.id, delivery);
    return delivery;
  }

  async findById(id: string): Promise<Delivery | null> {
    return this.deliveries.get(id) ?? null;
  }

  async listByTrade(tradeId: string): Promise<Delivery[]> {
    return Array.from(this.deliveries.values()).filter((d) => d.tradeId === tradeId);
  }

  async update(delivery: Delivery): Promise<Delivery> {
    this.deliveries.set(delivery.id, delivery);
    return delivery;
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.deliveries.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.deliveries.clear();
    for (const item of items as Delivery[]) {
      this.deliveries.set(item.id, item);
    }
  }
}

/** repository تراکنش POS در حافظه. */
export class InMemoryPosTransactionRepository implements PosTransactionRepository {
  private readonly transactions = new Map<string, PosTransaction>();

  async create(transaction: PosTransaction): Promise<PosTransaction> {
    this.transactions.set(transaction.id, transaction);
    return transaction;
  }

  async findById(id: string): Promise<PosTransaction | null> {
    return this.transactions.get(id) ?? null;
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<PosTransaction>> {
    return paginateKeifi(
      Array.from(this.transactions.values()).filter((t) => t.organizationId === organizationId),
      options,
    );
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.transactions.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.transactions.clear();
    for (const item of items as PosTransaction[]) {
      this.transactions.set(item.id, item);
    }
  }
}

/** repository سفارش تعمیر/سفارشی در حافظه. */
export class InMemoryRepairOrderRepository implements RepairOrderRepository {
  private readonly orders = new Map<string, RepairOrder>();

  async create(order: RepairOrder): Promise<RepairOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async findById(id: string): Promise<RepairOrder | null> {
    return this.orders.get(id) ?? null;
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<RepairOrder>> {
    return paginateKeifi(
      Array.from(this.orders.values()).filter((o) => o.organizationId === organizationId),
      options,
    );
  }

  async update(order: RepairOrder): Promise<RepairOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.orders.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.orders.clear();
    for (const item of items as RepairOrder[]) {
      this.orders.set(item.id, item);
    }
  }
}
