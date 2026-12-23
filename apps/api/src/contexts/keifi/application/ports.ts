/**
 * Keifi context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { TradeTemplate } from '../domain/trade-template.js';
import type { Trade } from '../domain/trade.js';
import type { Delivery } from '../domain/delivery.js';
import type { PosTransaction } from '../domain/pos.js';
import type { RepairOrder } from '../domain/repair.js';

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** گزینه‌های صفحه‌بندی فهرست‌های keifi. */
export interface KeifiListOptions {
  limit?: number | undefined;
  offset?: number | undefined;
}

/** صفحهٔ نتیجهٔ فهرست keifi (items + total کل). */
export interface KeifiPage<T> {
  items: T[];
  total: number;
}

/** پورت دسترسی به قالب‌های معامله. */
export interface TradeTemplateRepository {
  create(template: TradeTemplate): Promise<TradeTemplate>;
  findById(id: string, organizationId?: string): Promise<TradeTemplate | null>;
  findByCode(organizationId: string, code: string): Promise<TradeTemplate | null>;
  listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<TradeTemplate>>;
  update(template: TradeTemplate): Promise<TradeTemplate>;
}

/** پورت دسترسی به معاملات. */
export interface TradeRepository {
  create(trade: Trade): Promise<Trade>;
  findById(id: string, organizationId?: string): Promise<Trade | null>;
  listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<Trade>>;
  update(trade: Trade): Promise<Trade>;
}

/** پورت دسترسی به تحویل‌ها. */
export interface DeliveryRepository {
  create(delivery: Delivery): Promise<Delivery>;
  findById(id: string, organizationId?: string): Promise<Delivery | null>;
  listByTrade(tradeId: string, organizationId?: string): Promise<Delivery[]>;
  update(delivery: Delivery): Promise<Delivery>;
}

/** پورت دسترسی به تراکنش‌های POS. */
export interface PosTransactionRepository {
  create(transaction: PosTransaction): Promise<PosTransaction>;
  findById(id: string, organizationId?: string): Promise<PosTransaction | null>;
  listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<PosTransaction>>;
}

/** پورت دسترسی به سفارش‌های تعمیر/سفارشی. */
export interface RepairOrderRepository {
  create(order: RepairOrder): Promise<RepairOrder>;
  findById(id: string, organizationId?: string): Promise<RepairOrder | null>;
  listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<RepairOrder>>;
  update(order: RepairOrder): Promise<RepairOrder>;
}
