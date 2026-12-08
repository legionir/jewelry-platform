/**
 * Procurement context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { Rfq, RfqStatus } from '../domain/rfq.js';
import type { Quotation, QuotationStatus } from '../domain/quotation.js';
import type { PurchaseOrder, PurchaseOrderStatus } from '../domain/purchase-order.js';
import type { SalesOrder, SalesOrderStatus } from '../domain/sales-order.js';
import type { ChangeRequest, ChangeRequestStatus } from '../domain/change-request.js';

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** systemClock پیش‌فرض. */
export const systemClock: Clock = {
  now: () => new Date(),
};

/** uuidGenerator پیش‌فرض با crypto.randomUUID. */
export const uuidGenerator: IdGenerator = {
  generate: () => crypto.randomUUID(),
};

/** گزینه‌های فهرست RFQ. */
export interface ListRfqsOptions {
  readonly status?: RfqStatus;
  readonly sourceOrganizationId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به RFQها (tenant-scoped). */
export interface RfqRepository {
  create(rfq: Rfq): Promise<Rfq>;
  save(rfq: Rfq): Promise<Rfq>;
  findById(organizationId: string, id: string): Promise<Rfq | null>;
  /** جست‌وجو برای طرفین سند (خریدار یا تأمین‌کننده) در اسناد دوطرفه. */
  findByIdAsParty(partyOrganizationId: string, id: string): Promise<Rfq | null>;
  findByCode(organizationId: string, code: string): Promise<Rfq | null>;
  listByOrganization(organizationId: string, options: ListRfqsOptions): Promise<{ items: Rfq[]; total: number }>;
}

/** گزینه‌های فهرست Quotation. */
export interface ListQuotationsOptions {
  readonly status?: QuotationStatus;
  readonly rfqId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به نقل‌قول‌ها (tenant-scoped). */
export interface QuotationRepository {
  create(quotation: Quotation): Promise<Quotation>;
  save(quotation: Quotation): Promise<Quotation>;
  findById(organizationId: string, id: string): Promise<Quotation | null>;
  /** جست‌وجو برای طرفین سند (صادرکننده یا خریدار) در اسناد دوطرفه. */
  findByIdAsParty(partyOrganizationId: string, id: string): Promise<Quotation | null>;
  findByCode(organizationId: string, code: string): Promise<Quotation | null>;
  listByOrganization(organizationId: string, options: ListQuotationsOptions): Promise<{ items: Quotation[]; total: number }>;
}

/** گزینه‌های فهرست سفارش خرید. */
export interface ListPurchaseOrdersOptions {
  readonly status?: PurchaseOrderStatus;
  readonly supplierOrganizationId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به سفارش‌های خرید (tenant-scoped). */
export interface PurchaseOrderRepository {
  create(order: PurchaseOrder): Promise<PurchaseOrder>;
  save(order: PurchaseOrder): Promise<PurchaseOrder>;
  findById(organizationId: string, id: string): Promise<PurchaseOrder | null>;
  findByCode(organizationId: string, code: string): Promise<PurchaseOrder | null>;
  listByOrganization(organizationId: string, options: ListPurchaseOrdersOptions): Promise<{ items: PurchaseOrder[]; total: number }>;
}

/** گزینه‌های فهرست سفارش فروش. */
export interface ListSalesOrdersOptions {
  readonly status?: SalesOrderStatus;
  readonly buyerOrganizationId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به سفارش‌های فروش در دفتر فروشنده (tenant-scoped). */
export interface SalesOrderRepository {
  create(order: SalesOrder): Promise<SalesOrder>;
  save(order: SalesOrder): Promise<SalesOrder>;
  findById(organizationId: string, id: string): Promise<SalesOrder | null>;
  /** جست‌وجوی سند فروش از روی شناسهٔ سفارش خرید مبدأ (برای همگام‌سازی دوطرفه). */
  findBySourcePurchaseOrderId(organizationId: string, sourcePurchaseOrderId: string): Promise<SalesOrder | null>;
  listByOrganization(organizationId: string, options: ListSalesOrdersOptions): Promise<{ items: SalesOrder[]; total: number }>;
}

/** گزینه‌های فهرست ChangeRequest. */
export interface ListChangeRequestsOptions {
  readonly status?: ChangeRequestStatus;
  readonly purchaseOrderId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به ChangeRequestها (tenant-scoped). */
export interface ChangeRequestRepository {
  create(changeRequest: ChangeRequest): Promise<ChangeRequest>;
  save(changeRequest: ChangeRequest): Promise<ChangeRequest>;
  findById(organizationId: string, id: string): Promise<ChangeRequest | null>;
  listByOrganization(organizationId: string, options: ListChangeRequestsOptions): Promise<{ items: ChangeRequest[]; total: number }>;
}
