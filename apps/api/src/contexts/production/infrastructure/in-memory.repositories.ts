/*
 * Production context — پیاده‌ای in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود. دفتر audit
 * append-only است و نسخه‌های BOM/routing فقط افزایشی‌اند: بستن بازهٔ اعتبار
 * تنها «validTo» را تغییر می‌دهد و هیچ‌کدام نسخهٔ قبلی را بازنویسی نمی‌کنند.
 */

import type { ProductionOrder } from '../domain/production-order.js';
import type { Bom } from '../domain/bom.js';
import type { Routing, OperationType } from '../domain/routing.js';
import type { ProductionAuditEntry } from '../domain/audit.js';
import type { KarigarProfile } from '../domain/karigar.js';
import type { WorkOrder } from '../domain/work-order.js';
import type { JobTicket } from '../domain/job-ticket.js';
import type { MaterialTransaction } from '../domain/material-transaction.js';
import type {
  BomRepository,
  Clock,
  FinishedGoodsReceiptRepository,
  IdGenerator,
  JobTicketRepository,
  KarigarRepository,
  ListJobTicketsOptions,
  ListKarigarsOptions,
  ListWorkOrdersOptions,
  MaterialTransactionRepository,
  ProductionAuditRepository,
  ProductionOrderRepository,
  QcRepository,
  RoutingRepository,
  WorkOrderRepository,
} from '../application/ports.js';
import type { FinishedGoodsReceipt, ProductionQcRecord } from '../domain/qc.js';

/** repository in-memory دستورهای تولید. */
export class InMemoryProductionOrderRepository implements ProductionOrderRepository {
  private readonly orders = new Map<string, ProductionOrder>();

  async create(order: ProductionOrder): Promise<ProductionOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async save(order: ProductionOrder): Promise<ProductionOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async findById(organizationId: string, id: string): Promise<ProductionOrder | null> {
    const order = this.orders.get(id);
    if (order === undefined || order.organizationId !== organizationId) {
      return null;
    }
    return order;
  }

  async findByCode(organizationId: string, code: string): Promise<ProductionOrder | null> {
    const orders = [...this.orders.values()].filter(
      (order) => order.organizationId === organizationId && order.code === code,
    );
    return orders.length === 0 ? null : orders[0];
  }

  async listByOrganization(
    organizationId: string,
    options?: {
      status?: string;
      productId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: ProductionOrder[]; total: number }> {
    const filtered = [...this.orders.values()].filter(
      (order) => order.organizationId === organizationId,
    );
    const matched = filtered.filter((order) => {
      if (options?.status !== undefined && order.status !== options.status) {
        return false;
      }
      if (options?.productId !== undefined && order.productId !== options.productId) {
        return false;
      }
      return true;
    });
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? matched.length;
    return {
      items: matched.slice(offset, offset + limit),
      total: matched.length,
    };
  }
}

/** repository in-memory نسخه‌های BOM — append-only. */
export class InMemoryBomRepository implements BomRepository {
  private readonly boms = new Map<string, Bom>();

  async create(bom: Bom): Promise<Bom> {
    this.boms.set(bom.id, bom);
    return bom;
  }

  async closeVersion(organizationId: string, id: string, validTo: Date): Promise<Bom> {
    const existing = this.boms.get(id);
    if (existing === undefined || existing.organizationId !== organizationId) {
      throw new Error(`BOM version not found: ${id}`);
    }
    const closed: Bom = { ...existing, validTo };
    this.boms.set(id, closed);
    return closed;
  }

  async findById(organizationId: string, id: string): Promise<Bom | null> {
    const bom = this.boms.get(id);
    if (bom === undefined || bom.organizationId !== organizationId) {
      return null;
    }
    return bom;
  }

  async listByProduct(organizationId: string, productId: string): Promise<Bom[]> {
    return [...this.boms.values()]
      .filter((bom) => bom.organizationId === organizationId && bom.productId === productId)
      .sort((a, b) => a.version - b.version);
  }

  async findLatestByProduct(organizationId: string, productId: string): Promise<Bom | null> {
    const versions = await this.listByProduct(organizationId, productId);
    return versions.length === 0 ? null : versions[versions.length - 1];
  }
}

/** repository in-memory نسخه‌های routing — append-only. */
export class InMemoryRoutingRepository implements RoutingRepository {
  private readonly routings = new Map<string, Routing>();

  async create(routing: Routing): Promise<Routing> {
    this.routings.set(routing.id, routing);
    return routing;
  }

  async closeVersion(organizationId: string, id: string, validTo: Date): Promise<Routing> {
    const existing = this.routings.get(id);
    if (existing === undefined || existing.organizationId !== organizationId) {
      throw new Error(`Routing version not found: ${id}`);
    }
    const closed: Routing = { ...existing, validTo };
    this.routings.set(id, closed);
    return closed;
  }

  async findById(organizationId: string, id: string): Promise<Routing | null> {
    const routing = this.routings.get(id);
    if (routing === undefined || routing.organizationId !== organizationId) {
      return null;
    }
    return routing;
  }

  async listByProduct(organizationId: string, productId: string): Promise<Routing[]> {
    return [...this.routings.values()]
      .filter(
        (routing) => routing.organizationId === organizationId && routing.productId === productId,
      )
      .sort((a, b) => a.version - b.version);
  }

  async findLatestByProduct(organizationId: string, productId: string): Promise<Routing | null> {
    const versions = await this.listByProduct(organizationId, productId);
    return versions.length === 0 ? null : versions[versions.length - 1];
  }
}

/** repository in-memory دفتر audit تولید — append-only. */
export class InMemoryProductionAuditRepository implements ProductionAuditRepository {
  private readonly entries: ProductionAuditEntry[] = [];

  async append(entry: ProductionAuditEntry): Promise<ProductionAuditEntry> {
    this.entries.push(entry);
    return entry;
  }

  async listByOrganization(organizationId: string): Promise<ProductionAuditEntry[]> {
    return this.entries.filter((entry) => entry.organizationId === organizationId);
  }

  async listByEntity(organizationId: string, entityId: string): Promise<ProductionAuditEntry[]> {
    return this.entries.filter(
      (entry) => entry.organizationId === organizationId && entry.entityId === entityId,
    );
  }
}

/** ساعت قابل کنترل برای تست‌ها. */
export class FixedClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return new Date(this.current.getTime());
  }

  /** جابه‌جایی زمان جاری به لحظهٔ مشخص. */
  set(date: Date): void {
    this.current = date;
  }

  /** افزودن تعداد روز به زمان جاری. */
  advanceDays(days: number): void {
    this.current = new Date(this.current.getTime() + days * 86_400_000);
  }
}

/** تولید شناسهٔ ترتیبی قابل پیش‌بینی برای تست‌ها. */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly prefix = 'id') {}

  generate(): string {
    this.counter += 1;
    return `${this.prefix}-${this.counter.toString().padStart(4, '0')}`;
  }
}

/** repository in-memory پروفایل‌های استادکار/پیمانکار. */
export class InMemoryKarigarRepository implements KarigarRepository {
  private readonly profiles = new Map<string, KarigarProfile>();

  async create(profile: KarigarProfile): Promise<KarigarProfile> {
    this.profiles.set(profile.id, profile);
    return profile;
  }

  async save(profile: KarigarProfile): Promise<KarigarProfile> {
    this.profiles.set(profile.id, profile);
    return profile;
  }

  async findById(organizationId: string, id: string): Promise<KarigarProfile | null> {
    const profile = this.profiles.get(id);
    if (profile === undefined || profile.organizationId !== organizationId) {
      return null;
    }
    return profile;
  }

  async findByCode(organizationId: string, code: string): Promise<KarigarProfile | null> {
    const profiles = [...this.profiles.values()].filter(
      (p) => p.organizationId === organizationId && p.code === code,
    );
    return profiles.length === 0 ? null : profiles[0];
  }

  async listByOrganization(
    organizationId: string,
    options?: ListKarigarsOptions,
  ): Promise<{ items: KarigarProfile[]; total: number }> {
    let items = [...this.profiles.values()].filter((p) => p.organizationId === organizationId);
    if (options?.type !== undefined) {
      items = items.filter((p) => p.type === options.type);
    }
    if (options?.skill !== undefined) {
      items = items.filter((p) => p.skills.includes(options.skill as OperationType));
    }
    if (options?.active !== undefined) {
      items = items.filter((p) => p.active === options.active);
    }
    items.sort((a, b) => a.code.localeCompare(b.code));
    const total = items.length;
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory دستورهای کار. */
export class InMemoryWorkOrderRepository implements WorkOrderRepository {
  private readonly workOrders = new Map<string, WorkOrder>();

  async create(workOrder: WorkOrder): Promise<WorkOrder> {
    this.workOrders.set(workOrder.id, workOrder);
    return workOrder;
  }

  async save(workOrder: WorkOrder): Promise<WorkOrder> {
    this.workOrders.set(workOrder.id, workOrder);
    return workOrder;
  }

  async findById(organizationId: string, id: string): Promise<WorkOrder | null> {
    const workOrder = this.workOrders.get(id);
    if (workOrder === undefined || workOrder.organizationId !== organizationId) {
      return null;
    }
    return workOrder;
  }

  async findByCode(organizationId: string, code: string): Promise<WorkOrder | null> {
    const workOrders = [...this.workOrders.values()].filter(
      (wo) => wo.organizationId === organizationId && wo.code === code,
    );
    return workOrders.length === 0 ? null : workOrders[0];
  }

  async listByOrganization(
    organizationId: string,
    options?: ListWorkOrdersOptions,
  ): Promise<{ items: WorkOrder[]; total: number }> {
    let items = [...this.workOrders.values()].filter((wo) => wo.organizationId === organizationId);
    if (options?.status !== undefined) {
      items = items.filter((wo) => wo.status === options.status);
    }
    if (options?.productionOrderId !== undefined) {
      items = items.filter((wo) => wo.productionOrderId === options.productionOrderId);
    }
    items.sort((a, b) => a.code.localeCompare(b.code));
    const total = items.length;
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory Job Ticketها. */
export class InMemoryJobTicketRepository implements JobTicketRepository {
  private readonly jobTickets = new Map<string, JobTicket>();

  async create(jobTicket: JobTicket): Promise<JobTicket> {
    this.jobTickets.set(jobTicket.id, jobTicket);
    return jobTicket;
  }

  async save(jobTicket: JobTicket): Promise<JobTicket> {
    this.jobTickets.set(jobTicket.id, jobTicket);
    return jobTicket;
  }

  async findById(organizationId: string, id: string): Promise<JobTicket | null> {
    const jobTicket = this.jobTickets.get(id);
    if (jobTicket === undefined || jobTicket.organizationId !== organizationId) {
      return null;
    }
    return jobTicket;
  }

  async findByCode(organizationId: string, code: string): Promise<JobTicket | null> {
    const jobTickets = [...this.jobTickets.values()].filter(
      (jt) => jt.organizationId === organizationId && jt.code === code,
    );
    return jobTickets.length === 0 ? null : jobTickets[0];
  }

  async listByOrganization(
    organizationId: string,
    options?: ListJobTicketsOptions,
  ): Promise<{ items: JobTicket[]; total: number }> {
    let items = [...this.jobTickets.values()].filter((jt) => jt.organizationId === organizationId);
    if (options?.status !== undefined) {
      items = items.filter((jt) => jt.status === options.status);
    }
    if (options?.workOrderId !== undefined) {
      items = items.filter((jt) => jt.workOrderId === options.workOrderId);
    }
    if (options?.karigarId !== undefined) {
      items = items.filter((jt) => jt.karigarId === options.karigarId);
    }
    items.sort((a, b) => a.code.localeCompare(b.code));
    const total = items.length;
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory رویدادهای مصرف/ضایعات مواد — append-only (tenant-scoped). */
export class InMemoryMaterialTransactionRepository implements MaterialTransactionRepository {
  private readonly transactions = new Map<string, MaterialTransaction>();

  async append(transaction: MaterialTransaction): Promise<MaterialTransaction> {
    this.transactions.set(transaction.id, transaction);
    return transaction;
  }

  async findById(organizationId: string, id: string): Promise<MaterialTransaction | null> {
    const transaction = this.transactions.get(id);
    if (transaction === undefined || transaction.organizationId !== organizationId) {
      return null;
    }
    return transaction;
  }

  async listByJobTicket(organizationId: string, jobTicketId: string): Promise<MaterialTransaction[]> {
    return [...this.transactions.values()]
      .filter(
        (transaction) =>
          transaction.organizationId === organizationId && transaction.jobTicketId === jobTicketId,
      )
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  }

  async findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<MaterialTransaction | null> {
    const found = [...this.transactions.values()].find(
      (transaction) =>
        transaction.organizationId === organizationId &&
        transaction.idempotencyKey === idempotencyKey,
    );
    return found ?? null;
  }
}

/** repository in-memory سوابق QC — append-only (tenant-scoped). */
export class InMemoryQcRepository implements QcRepository {
  private readonly records = new Map<string, ProductionQcRecord>();

  async create(record: ProductionQcRecord): Promise<ProductionQcRecord> {
    this.records.set(record.id, record);
    return record;
  }

  async findById(organizationId: string, id: string): Promise<ProductionQcRecord | null> {
    const record = this.records.get(id);
    if (record === undefined || record.organizationId !== organizationId) {
      return null;
    }
    return record;
  }

  async listByWorkOrder(organizationId: string, workOrderId: string): Promise<ProductionQcRecord[]> {
    return [...this.records.values()]
      .filter((record) => record.organizationId === organizationId && record.workOrderId === workOrderId)
      .sort((a, b) => a.inspectedAt.getTime() - b.inspectedAt.getTime());
  }
}

/** repository in-memory دفتر رسید کالای نهایی — append-only (tenant-scoped). */
export class InMemoryFinishedGoodsReceiptRepository implements FinishedGoodsReceiptRepository {
  private readonly receipts = new Map<string, FinishedGoodsReceipt>();

  async append(receipt: FinishedGoodsReceipt): Promise<FinishedGoodsReceipt> {
    this.receipts.set(receipt.id, receipt);
    return receipt;
  }

  async findById(organizationId: string, id: string): Promise<FinishedGoodsReceipt | null> {
    const receipt = this.receipts.get(id);
    if (receipt === undefined || receipt.organizationId !== organizationId) {
      return null;
    }
    return receipt;
  }

  async listByOrganization(organizationId: string): Promise<FinishedGoodsReceipt[]> {
    return [...this.receipts.values()]
      .filter((receipt) => receipt.organizationId === organizationId)
      .sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime());
  }

  async findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<FinishedGoodsReceipt | null> {
    const found = [...this.receipts.values()].find(
      (receipt) =>
        receipt.organizationId === organizationId && receipt.idempotencyKey === idempotencyKey,
    );
    return found ?? null;
  }
}

/** Cost snapshots are append-only and tenant-scoped. */
export class InMemoryProductionCostRepository {
  private readonly snapshots = new Map<string, import('../domain/costing.js').ProductionCostSnapshot>();

  async append(snapshot: import('../domain/costing.js').ProductionCostSnapshot) {
    if (this.snapshots.has(snapshot.id)) throw new Error(`Duplicate production cost id: ${snapshot.id}`);
    this.snapshots.set(snapshot.id, structuredClone(snapshot));
    return structuredClone(snapshot);
  }

  async listByOrder(organizationId: string, productionOrderId: string) {
    return [...this.snapshots.values()]
      .filter((item) => item.organizationId === organizationId && item.productionOrderId === productionOrderId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((item) => structuredClone(item));
  }
}
