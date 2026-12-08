/**
 * Production context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { ProductionOrder, ProductionOrderStatus } from '../domain/production-order.js';
import type { Bom } from '../domain/bom.js';
import type { Routing } from '../domain/routing.js';
import type { ProductionAuditEntry } from '../domain/audit.js';
import type { KarigarProfile, KarigarType } from '../domain/karigar.js';
import type { OperationType } from '../domain/routing.js';
import type { WorkOrder, WorkOrderStatus } from '../domain/work-order.js';
import type { JobTicket, JobTicketStatus } from '../domain/job-ticket.js';
import type { MaterialTransaction } from '../domain/material-transaction.js';
import type { ProductionQcRecord, FinishedGoodsReceipt } from '../domain/qc.js';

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

/** گزینه‌های فهرست دستورهای تولید. */
export interface ListProductionOrdersOptions {
  readonly status?: ProductionOrderStatus;
  readonly productId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به دستورهای تولید (tenant-scoped). */
export interface ProductionOrderRepository {
  create(order: ProductionOrder): Promise<ProductionOrder>;
  /** به‌روزرسانی سند موجود؛ نسخهٔ قبلی با همان id جایگزین می‌شود. */
  save(order: ProductionOrder): Promise<ProductionOrder>;
  findById(organizationId: string, id: string): Promise<ProductionOrder | null>;
  findByCode(organizationId: string, code: string): Promise<ProductionOrder | null>;
  listByOrganization(
    organizationId: string,
    options?: ListProductionOrdersOptions,
  ): Promise<{ items: ProductionOrder[]; total: number }>;
}

/** پورت دسترسی به نسخه‌های BOM — append-only (نسخهٔ موجود بازنویسی نمی‌شود). */
export interface BomRepository {
  /** ثبت نسخهٔ جدید؛ نسخهٔ قبلی همان محصول در صورت نیاز بسته می‌شود. */
  create(bom: Bom): Promise<Bom>;
  /** بستن بازهٔ اعتبار نسخهٔ قبلی (فقط validTo تغییر می‌کند). */
  closeVersion(organizationId: string, id: string, validTo: Date): Promise<Bom>;
  findById(organizationId: string, id: string): Promise<Bom | null>;
  listByProduct(organizationId: string, productId: string): Promise<Bom[]>;
  /** آخرین نسخهٔ ثبت‌شده برای محصول (بیشترین version). */
  findLatestByProduct(organizationId: string, productId: string): Promise<Bom | null>;
}

/** پورت دسترسی به نسخه‌های routing — append-only. */
export interface RoutingRepository {
  create(routing: Routing): Promise<Routing>;
  closeVersion(organizationId: string, id: string, validTo: Date): Promise<Routing>;
  findById(organizationId: string, id: string): Promise<Routing | null>;
  listByProduct(organizationId: string, productId: string): Promise<Routing[]>;
  findLatestByProduct(organizationId: string, productId: string): Promise<Routing | null>;
}

/** پورت دفتر audit تولید — append-only. */
export interface ProductionAuditRepository {
  append(entry: ProductionAuditEntry): Promise<ProductionAuditEntry>;
  listByOrganization(organizationId: string): Promise<ProductionAuditEntry[]>;
  listByEntity(organizationId: string, entityId: string): Promise<ProductionAuditEntry[]>;
}

/** گزینه‌های فهرست پروفایل‌های استادکار/پیمانکار. */
export interface ListKarigarsOptions {
  readonly type?: KarigarType;
  readonly skill?: OperationType;
  readonly active?: boolean;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به پروفایل‌های استادکار/پیمانکار (tenant-scoped). */
export interface KarigarRepository {
  create(profile: KarigarProfile): Promise<KarigarProfile>;
  save(profile: KarigarProfile): Promise<KarigarProfile>;
  findById(organizationId: string, id: string): Promise<KarigarProfile | null>;
  findByCode(organizationId: string, code: string): Promise<KarigarProfile | null>;
  listByOrganization(
    organizationId: string,
    options?: ListKarigarsOptions,
  ): Promise<{ items: KarigarProfile[]; total: number }>;
}

/** گزینه‌های فهرست دستورهای کار. */
export interface ListWorkOrdersOptions {
  readonly status?: WorkOrderStatus;
  readonly productionOrderId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به دستورهای کار (tenant-scoped). */
export interface WorkOrderRepository {
  create(workOrder: WorkOrder): Promise<WorkOrder>;
  save(workOrder: WorkOrder): Promise<WorkOrder>;
  findById(organizationId: string, id: string): Promise<WorkOrder | null>;
  findByCode(organizationId: string, code: string): Promise<WorkOrder | null>;
  listByOrganization(
    organizationId: string,
    options?: ListWorkOrdersOptions,
  ): Promise<{ items: WorkOrder[]; total: number }>;
}

/** گزینه‌های فهرست Job Ticketها. */
export interface ListJobTicketsOptions {
  readonly status?: JobTicketStatus;
  readonly workOrderId?: string;
  readonly karigarId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت دسترسی به Job Ticketها (tenant-scoped). */
export interface JobTicketRepository {
  create(jobTicket: JobTicket): Promise<JobTicket>;
  save(jobTicket: JobTicket): Promise<JobTicket>;
  findById(organizationId: string, id: string): Promise<JobTicket | null>;
  findByCode(organizationId: string, code: string): Promise<JobTicket | null>;
  listByOrganization(
    organizationId: string,
    options?: ListJobTicketsOptions,
  ): Promise<{ items: JobTicket[]; total: number }>;
}

/** پورت دسترسی به رویدادهای مصرف/ضایعات مواد — append-only (tenant-scoped). */
export interface MaterialTransactionRepository {
  /** افزودن یک ردیف جدید به دفتر (تنها عملیات نوشتن). */
  append(transaction: MaterialTransaction): Promise<MaterialTransaction>;
  findById(organizationId: string, id: string): Promise<MaterialTransaction | null>;
  /** همه رویدادهای یک Job Ticket به ترتیب ثبت. */
  listByJobTicket(organizationId: string, jobTicketId: string): Promise<MaterialTransaction[]>;
  /** رویداد ثبت‌شده با کلید یکتایی برای این tenant (برای idempotency). */
  findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<MaterialTransaction | null>;
}

/** پورت دسترسی به سوابق QC — append-only (tenant-scoped). */
export interface QcRepository {
  /** ثبت یک سابقهٔ QC جدید (پذیرش/رد). */
  create(record: ProductionQcRecord): Promise<ProductionQcRecord>;
  findById(organizationId: string, id: string): Promise<ProductionQcRecord | null>;
  /** همهٔ سوابق QC یک دستور کار به ترتیب ثبت. */
  listByWorkOrder(organizationId: string, workOrderId: string): Promise<ProductionQcRecord[]>;
}

/** پورت دفتر رسید کالای نهایی — append-only (tenant-scoped). */
export interface FinishedGoodsReceiptRepository {
  /** افزودن یک ردیف جدید به دفتر رسید (تنها عملیات نوشتن). */
  append(receipt: FinishedGoodsReceipt): Promise<FinishedGoodsReceipt>;
  findById(organizationId: string, id: string): Promise<FinishedGoodsReceipt | null>;
  /** همهٔ رسیدهای یک سازمان به ترتیب ثبت. */
  listByOrganization(organizationId: string): Promise<FinishedGoodsReceipt[]>;
  /** رسید با کلید یکتایی برای این tenant (برای idempotency). */
  findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<FinishedGoodsReceipt | null>;
}
