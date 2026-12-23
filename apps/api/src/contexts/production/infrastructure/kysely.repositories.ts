/**
 * Production / QC — پیاده‌سازی Kysely روی جداول 011_production.
 * خطوط/قطعات/عملیات/نرخ‌ها در ستون‌های jsonb و تاریخ‌ها به Date نگاشته می‌شوند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { ProductionOrder } from '../domain/production-order.js';
import type { Bom, BomComponent } from '../domain/bom.js';
import type { Routing, RoutingOperation } from '../domain/routing.js';
import type { ProductionAuditEntry } from '../domain/audit.js';
import type { KarigarProfile, KarigarRate } from '../domain/karigar.js';
import type { WorkOrder, WorkOrderOperation } from '../domain/work-order.js';
import type { JobTicket, JobTicketMaterialLine } from '../domain/job-ticket.js';
import type { MaterialTransaction } from '../domain/material-transaction.js';
import type { FinishedGoodsReceipt, ProductionQcRecord } from '../domain/qc.js';
import type {
  BomRepository, FinishedGoodsReceiptRepository, JobTicketRepository, KarigarRepository,
  ListJobTicketsOptions, ListKarigarsOptions, ListProductionOrdersOptions, ListWorkOrdersOptions,
  MaterialTransactionRepository, ProductionAuditRepository, ProductionOrderRepository, QcRepository,
  RoutingRepository, WorkOrderRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const s = (v: unknown): string => String(v);
const os = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const d = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const od = (v: unknown): Date | null => (v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v)));
const json = <T>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined) return fallback;
  return (typeof v === 'string' ? JSON.parse(v) : v) as T;
};
const num = (v: unknown): number => Number(v);
const J = (v: unknown): string => JSON.stringify(v ?? []);

async function inTenant<T>(db: Db, org: string, fn: (db: Db) => Promise<T>): Promise<T> {
  return withEffectiveTenant(db, org, async (trx) => fn(trx as unknown as Db));
}
async function updateById(db: Db, table: string, id: string, values: Record<string, unknown>): Promise<void> {
  // نام جدول فقط از ثابت‌های همین فایل می‌آید.
  await (db as unknown as Kysely<Record<string, Record<string, unknown>>>)
    .updateTable(table).set(values).where('id', '=', id).execute();
}
async function insertRow(db: Db, table: string, values: Record<string, unknown>): Promise<void> {
  await (db as unknown as Kysely<Record<string, Record<string, unknown>>>)
    .insertInto(table).values(values).execute();
}

// ---------- ProductionOrder ----------
function toOrder(r: Row): ProductionOrder {
  return {
    id: s(r.id), organizationId: s(r.organization_id), code: s(r.code), productId: s(r.product_id),
    quantity: s(r.quantity), status: s(r.status) as ProductionOrder['status'], requestedDate: d(r.requested_date),
    promisedDate: od(r.promised_date), priority: s(r.priority) as ProductionOrder['priority'], notes: os(r.notes),
    bomVersionId: os(r.bom_version_id), routingVersionId: os(r.routing_version_id),
    releasedAt: od(r.released_at), closedAt: od(r.closed_at), cancelReason: os(r.cancel_reason),
    createdAt: d(r.created_at), updatedAt: d(r.updated_at),
  };
}
function orderValues(o: ProductionOrder): Record<string, unknown> {
  return {
    id: o.id, organization_id: o.organizationId, code: o.code, product_id: o.productId, quantity: o.quantity,
    status: o.status, requested_date: o.requestedDate, promised_date: o.promisedDate, priority: o.priority,
    notes: o.notes, bom_version_id: o.bomVersionId, routing_version_id: o.routingVersionId,
    released_at: o.releasedAt, closed_at: o.closedAt, cancel_reason: o.cancelReason,
    created_at: o.createdAt, updated_at: o.updatedAt,
  };
}
export class KyselyProductionOrderRepository implements ProductionOrderRepository {
  constructor(private readonly db: Db) {}
  async create(o: ProductionOrder): Promise<ProductionOrder> {
    await inTenant(this.db, o.organizationId, (db) => insertRow(db, 'production_orders', orderValues(o)));
    return o;
  }
  async save(o: ProductionOrder): Promise<ProductionOrder> {
    const { id: _id, organization_id: _org, created_at: _created, ...rest } = orderValues(o);
    await inTenant(this.db, o.organizationId, (db) => updateById(db, 'production_orders', o.id, rest));
    return o;
  }
  async findById(org: string, id: string): Promise<ProductionOrder | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('production_orders').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toOrder(r as Row);
  }
  async findByCode(org: string, code: string): Promise<ProductionOrder | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('production_orders').selectAll()
      .where('code', '=', code).executeTakeFirst());
    return r === undefined ? null : toOrder(r as Row);
  }
  async listByOrganization(
    org: string, options: ListProductionOrdersOptions = {},
  ): Promise<{ items: ProductionOrder[]; total: number }> {
    return inTenant(this.db, org, async (db) => {
      let base = db.selectFrom('production_orders');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.productId !== undefined) base = base.where('product_id', '=', options.productId);
      const c = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((x) => toOrder(x as Row)), total: Number(c?.count ?? 0) };
    });
  }
}

// ---------- BOM / Routing (نسخه‌دار) ----------
function toBom(r: Row): Bom {
  return {
    id: s(r.id), organizationId: s(r.organization_id), productId: s(r.product_id), version: num(r.version),
    components: json<BomComponent[]>(r.components, []), validFrom: d(r.valid_from), validTo: od(r.valid_to),
    createdAt: d(r.created_at), createdBy: s(r.created_by),
  };
}
function bomValues(b: Bom): Record<string, unknown> {
  return {
    id: b.id, organization_id: b.organizationId, product_id: b.productId, version: b.version,
    components: J(b.components), valid_from: b.validFrom, valid_to: b.validTo, created_at: b.createdAt,
    created_by: b.createdBy,
  };
}
export class KyselyBomRepository implements BomRepository {
  constructor(private readonly db: Db) {}
  async create(b: Bom): Promise<Bom> {
    await inTenant(this.db, b.organizationId, (db) => insertRow(db, 'boms', bomValues(b)));
    return b;
  }
  async closeVersion(org: string, id: string, validTo: Date): Promise<Bom> {
    return inTenant(this.db, org, async (db) => {
      const r = await db.selectFrom('boms').selectAll().where('id', '=', id).executeTakeFirst();
      if (r === undefined) throw new Error(`BOM version not found: ${id}`);
      await db.updateTable('boms').set({ valid_to: validTo } as never).where('id', '=', id).execute();
      return { ...toBom(r as Row), validTo };
    });
  }
  async findById(org: string, id: string): Promise<Bom | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('boms').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toBom(r as Row);
  }
  async listByProduct(org: string, productId: string): Promise<Bom[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('boms').selectAll()
      .where('product_id', '=', productId).orderBy('version', 'asc').execute());
    return rows.map((r) => toBom(r as Row));
  }
  async findLatestByProduct(org: string, productId: string): Promise<Bom | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('boms').selectAll()
      .where('product_id', '=', productId).orderBy('version', 'desc').limit(1).executeTakeFirst());
    return r === undefined ? null : toBom(r as Row);
  }
}

function toRouting(r: Row): Routing {
  return {
    id: s(r.id), organizationId: s(r.organization_id), productId: s(r.product_id), version: num(r.version),
    operations: json<RoutingOperation[]>(r.operations, []), validFrom: d(r.valid_from), validTo: od(r.valid_to),
    createdAt: d(r.created_at), createdBy: s(r.created_by),
  };
}
export class KyselyRoutingRepository implements RoutingRepository {
  constructor(private readonly db: Db) {}
  async create(x: Routing): Promise<Routing> {
    const values = {
      id: x.id, organization_id: x.organizationId, product_id: x.productId, version: x.version,
      operations: J(x.operations), valid_from: x.validFrom, valid_to: x.validTo, created_at: x.createdAt,
      created_by: x.createdBy,
    };
    await inTenant(this.db, x.organizationId, (db) => insertRow(db, 'routings', values));
    return x;
  }
  async closeVersion(org: string, id: string, validTo: Date): Promise<Routing> {
    return inTenant(this.db, org, async (db) => {
      const r = await db.selectFrom('routings').selectAll().where('id', '=', id).executeTakeFirst();
      if (r === undefined) throw new Error(`Routing version not found: ${id}`);
      await db.updateTable('routings').set({ valid_to: validTo } as never).where('id', '=', id).execute();
      return { ...toRouting(r as Row), validTo };
    });
  }
  async findById(org: string, id: string): Promise<Routing | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('routings').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toRouting(r as Row);
  }
  async listByProduct(org: string, productId: string): Promise<Routing[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('routings').selectAll()
      .where('product_id', '=', productId).orderBy('version', 'asc').execute());
    return rows.map((r) => toRouting(r as Row));
  }
  async findLatestByProduct(org: string, productId: string): Promise<Routing | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('routings').selectAll()
      .where('product_id', '=', productId).orderBy('version', 'desc').limit(1).executeTakeFirst());
    return r === undefined ? null : toRouting(r as Row);
  }
}

// ---------- ProductionAudit ----------
function toAudit(r: Row): ProductionAuditEntry {
  return {
    id: s(r.id), organizationId: s(r.organization_id), action: s(r.action) as ProductionAuditEntry['action'],
    entityType: s(r.entity_type), entityId: s(r.entity_id), actorId: s(r.actor_id),
    occurredAt: d(r.occurred_at), details: json(r.details, {}) as ProductionAuditEntry['details'],
    previousHash: os(r.previous_hash), hash: s(r.hash),
  };
}
export class KyselyProductionAuditRepository implements ProductionAuditRepository {
  constructor(private readonly db: Db) {}
  async append(e: ProductionAuditEntry): Promise<ProductionAuditEntry> {
    const values = {
      id: e.id, organization_id: e.organizationId, action: e.action, entity_type: e.entityType,
      entity_id: e.entityId, actor_id: e.actorId, occurred_at: e.occurredAt,
      details: JSON.stringify(e.details ?? {}), previous_hash: e.previousHash, hash: e.hash,
    };
    await inTenant(this.db, e.organizationId, (db) => insertRow(db, 'production_audit_entries', values));
    return e;
  }
  async listByOrganization(org: string): Promise<ProductionAuditEntry[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('production_audit_entries').selectAll()
      .orderBy('occurred_at', 'asc').orderBy('id', 'asc').execute());
    return rows.map((r) => toAudit(r as Row));
  }
  async listByEntity(org: string, entityId: string): Promise<ProductionAuditEntry[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('production_audit_entries').selectAll()
      .where('entity_id', '=', entityId).orderBy('occurred_at', 'asc').orderBy('id', 'asc').execute());
    return rows.map((r) => toAudit(r as Row));
  }
}

// ---------- Karigar ----------
function toKarigar(r: Row): KarigarProfile {
  return {
    id: s(r.id), organizationId: s(r.organization_id), code: s(r.code), name: s(r.name),
    type: s(r.type) as KarigarProfile['type'], phone: os(r.phone), skills: json(r.skills, []),
    rates: json<KarigarRate[]>(r.rates, []), active: Boolean(r.active), createdAt: d(r.created_at),
    updatedAt: d(r.updated_at),
  };
}
function karigarValues(k: KarigarProfile): Record<string, unknown> {
  return {
    id: k.id, organization_id: k.organizationId, code: k.code, name: k.name, type: k.type, phone: k.phone,
    skills: J(k.skills), rates: J(k.rates), active: k.active, created_at: k.createdAt, updated_at: k.updatedAt,
  };
}
export class KyselyKarigarRepository implements KarigarRepository {
  constructor(private readonly db: Db) {}
  async create(k: KarigarProfile): Promise<KarigarProfile> {
    await inTenant(this.db, k.organizationId, (db) => insertRow(db, 'karigars', karigarValues(k)));
    return k;
  }
  async save(k: KarigarProfile): Promise<KarigarProfile> {
    const { id: _id, organization_id: _org, created_at: _created, ...rest } = karigarValues(k);
    await inTenant(this.db, k.organizationId, (db) => updateById(db, 'karigars', k.id, rest));
    return k;
  }
  async findById(org: string, id: string): Promise<KarigarProfile | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('karigars').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toKarigar(r as Row);
  }
  async findByCode(org: string, code: string): Promise<KarigarProfile | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('karigars').selectAll()
      .where('code', '=', code).executeTakeFirst());
    return r === undefined ? null : toKarigar(r as Row);
  }
  async listByOrganization(
    org: string, options: ListKarigarsOptions = {},
  ): Promise<{ items: KarigarProfile[]; total: number }> {
    return inTenant(this.db, org, async (db) => {
      let base = db.selectFrom('karigars');
      if (options.type !== undefined) base = base.where('type', '=', options.type);
      if (options.active !== undefined) base = base.where('active', '=', options.active);
      if (options.skill !== undefined) {
        base = base.where((eb) => eb('skills', '@>', J([options.skill])));
      }
      const c = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('code', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((x) => toKarigar(x as Row)), total: Number(c?.count ?? 0) };
    });
  }
}

// ---------- WorkOrder ----------
function toWorkOrder(r: Row): WorkOrder {
  return {
    id: s(r.id), organizationId: s(r.organization_id), code: s(r.code),
    productionOrderId: s(r.production_order_id), status: s(r.status) as WorkOrder['status'],
    operations: json<WorkOrderOperation[]>(r.operations, []), createdAt: d(r.created_at),
    updatedAt: d(r.updated_at), cancelReason: os(r.cancel_reason),
  };
}
function workOrderValues(w: WorkOrder): Record<string, unknown> {
  return {
    id: w.id, organization_id: w.organizationId, code: w.code, production_order_id: w.productionOrderId,
    status: w.status, operations: J(w.operations), cancel_reason: w.cancelReason,
    created_at: w.createdAt, updated_at: w.updatedAt,
  };
}
export class KyselyWorkOrderRepository implements WorkOrderRepository {
  constructor(private readonly db: Db) {}
  async create(w: WorkOrder): Promise<WorkOrder> {
    await inTenant(this.db, w.organizationId, (db) => insertRow(db, 'work_orders', workOrderValues(w)));
    return w;
  }
  async save(w: WorkOrder): Promise<WorkOrder> {
    const { id: _id, organization_id: _org, created_at: _created, ...rest } = workOrderValues(w);
    await inTenant(this.db, w.organizationId, (db) => updateById(db, 'work_orders', w.id, rest));
    return w;
  }
  async findById(org: string, id: string): Promise<WorkOrder | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('work_orders').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toWorkOrder(r as Row);
  }
  async findByCode(org: string, code: string): Promise<WorkOrder | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('work_orders').selectAll()
      .where('code', '=', code).executeTakeFirst());
    return r === undefined ? null : toWorkOrder(r as Row);
  }
  async listByOrganization(
    org: string, options: ListWorkOrdersOptions = {},
  ): Promise<{ items: WorkOrder[]; total: number }> {
    return inTenant(this.db, org, async (db) => {
      let base = db.selectFrom('work_orders');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.productionOrderId !== undefined) {
        base = base.where('production_order_id', '=', options.productionOrderId);
      }
      const c = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((x) => toWorkOrder(x as Row)), total: Number(c?.count ?? 0) };
    });
  }
}

// ---------- JobTicket ----------
function toTicket(r: Row): JobTicket {
  return {
    id: s(r.id), organizationId: s(r.organization_id), code: s(r.code), workOrderId: s(r.work_order_id),
    productionOrderId: s(r.production_order_id), karigarId: s(r.karigar_id),
    status: s(r.status) as JobTicket['status'], lines: json<JobTicketMaterialLine[]>(r.lines, []),
    createdAt: d(r.created_at), updatedAt: d(r.updated_at), closedAt: od(r.closed_at),
    closeReason: os(r.close_reason), cancelReason: os(r.cancel_reason),
  };
}
function ticketValues(t: JobTicket): Record<string, unknown> {
  return {
    id: t.id, organization_id: t.organizationId, code: t.code, work_order_id: t.workOrderId,
    production_order_id: t.productionOrderId, karigar_id: t.karigarId, status: t.status, lines: J(t.lines),
    created_at: t.createdAt, updated_at: t.updatedAt, closed_at: t.closedAt, close_reason: t.closeReason,
    cancel_reason: t.cancelReason,
  };
}
export class KyselyJobTicketRepository implements JobTicketRepository {
  constructor(private readonly db: Db) {}
  async create(t: JobTicket): Promise<JobTicket> {
    await inTenant(this.db, t.organizationId, (db) => insertRow(db, 'job_tickets', ticketValues(t)));
    return t;
  }
  async save(t: JobTicket): Promise<JobTicket> {
    const { id: _id, organization_id: _org, created_at: _created, ...rest } = ticketValues(t);
    await inTenant(this.db, t.organizationId, (db) => updateById(db, 'job_tickets', t.id, rest));
    return t;
  }
  async findById(org: string, id: string): Promise<JobTicket | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('job_tickets').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toTicket(r as Row);
  }
  async findByCode(org: string, code: string): Promise<JobTicket | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('job_tickets').selectAll()
      .where('code', '=', code).executeTakeFirst());
    return r === undefined ? null : toTicket(r as Row);
  }
  async listByOrganization(
    org: string, options: ListJobTicketsOptions = {},
  ): Promise<{ items: JobTicket[]; total: number }> {
    return inTenant(this.db, org, async (db) => {
      let base = db.selectFrom('job_tickets');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.workOrderId !== undefined) base = base.where('work_order_id', '=', options.workOrderId);
      if (options.karigarId !== undefined) base = base.where('karigar_id', '=', options.karigarId);
      const c = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((x) => toTicket(x as Row)), total: Number(c?.count ?? 0) };
    });
  }
}

// ---------- MaterialTransaction (append-only + idempotency) ----------
function toMaterial(r: Row): MaterialTransaction {
  return {
    id: s(r.id), organizationId: s(r.organization_id), jobTicketId: s(r.job_ticket_id), lineId: s(r.line_id),
    materialId: s(r.material_id), type: s(r.type) as MaterialTransaction['type'], quantity: s(r.quantity),
    actorId: s(r.actor_id), occurredAt: d(r.occurred_at), createdAt: d(r.created_at),
    idempotencyKey: s(r.idempotency_key),
  };
}
export class KyselyMaterialTransactionRepository implements MaterialTransactionRepository {
  constructor(private readonly db: Db) {}
  async append(t: MaterialTransaction): Promise<MaterialTransaction> {
    const values = {
      id: t.id, organization_id: t.organizationId, job_ticket_id: t.jobTicketId, line_id: t.lineId,
      material_id: t.materialId, type: t.type, quantity: t.quantity, actor_id: t.actorId,
      occurred_at: t.occurredAt, created_at: t.createdAt, idempotency_key: t.idempotencyKey,
    };
    await inTenant(this.db, t.organizationId, (db) => insertRow(db, 'material_transactions', values));
    return t;
  }
  async findById(org: string, id: string): Promise<MaterialTransaction | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('material_transactions').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toMaterial(r as Row);
  }
  async listByJobTicket(org: string, jobTicketId: string): Promise<MaterialTransaction[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('material_transactions').selectAll()
      .where('job_ticket_id', '=', jobTicketId).orderBy('occurred_at', 'asc').orderBy('id', 'asc').execute());
    return rows.map((r) => toMaterial(r as Row));
  }
  async findByIdempotencyKey(org: string, key: string): Promise<MaterialTransaction | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('material_transactions').selectAll()
      .where('idempotency_key', '=', key).executeTakeFirst());
    return r === undefined ? null : toMaterial(r as Row);
  }
}

// ---------- QC + FinishedGoods ----------
function toQc(r: Row): ProductionQcRecord {
  return {
    id: s(r.id), organizationId: s(r.organization_id), workOrderId: s(r.work_order_id), quantity: s(r.quantity),
    disposition: s(r.disposition) as ProductionQcRecord['disposition'], notes: os(r.notes),
    inspectedBy: s(r.inspected_by), inspectedAt: d(r.inspected_at),
  };
}
export class KyselyQcRepository implements QcRepository {
  constructor(private readonly db: Db) {}
  async create(q: ProductionQcRecord): Promise<ProductionQcRecord> {
    const values = {
      id: q.id, organization_id: q.organizationId, work_order_id: q.workOrderId, quantity: q.quantity,
      disposition: q.disposition, notes: q.notes, inspected_by: q.inspectedBy, inspected_at: q.inspectedAt,
    };
    await inTenant(this.db, q.organizationId, (db) => insertRow(db, 'qc_records', values));
    return q;
  }
  async findById(org: string, id: string): Promise<ProductionQcRecord | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('qc_records').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toQc(r as Row);
  }
  async listByWorkOrder(org: string, workOrderId: string): Promise<ProductionQcRecord[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('qc_records').selectAll()
      .where('work_order_id', '=', workOrderId).orderBy('inspected_at', 'asc').execute());
    return rows.map((r) => toQc(r as Row));
  }
}

function toFinished(r: Row): FinishedGoodsReceipt {
  return {
    id: s(r.id), organizationId: s(r.organization_id), workOrderId: s(r.work_order_id),
    qcRecordId: s(r.qc_record_id), quantity: s(r.quantity), postedBy: s(r.posted_by),
    postedAt: d(r.posted_at), idempotencyKey: os(r.idempotency_key),
  };
}
export class KyselyFinishedGoodsReceiptRepository implements FinishedGoodsReceiptRepository {
  constructor(private readonly db: Db) {}
  async append(f: FinishedGoodsReceipt): Promise<FinishedGoodsReceipt> {
    const values = {
      id: f.id, organization_id: f.organizationId, work_order_id: f.workOrderId, qc_record_id: f.qcRecordId,
      quantity: f.quantity, posted_by: f.postedBy, posted_at: f.postedAt, idempotency_key: f.idempotencyKey,
    };
    await inTenant(this.db, f.organizationId, (db) => insertRow(db, 'finished_goods_receipts', values));
    return f;
  }
  async findById(org: string, id: string): Promise<FinishedGoodsReceipt | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('finished_goods_receipts').selectAll()
      .where('id', '=', id).executeTakeFirst());
    return r === undefined ? null : toFinished(r as Row);
  }
  async listByOrganization(org: string): Promise<FinishedGoodsReceipt[]> {
    const rows = await inTenant(this.db, org, (db) => db.selectFrom('finished_goods_receipts').selectAll()
      .orderBy('posted_at', 'asc').execute());
    return rows.map((r) => toFinished(r as Row));
  }
  async findByIdempotencyKey(org: string, key: string): Promise<FinishedGoodsReceipt | null> {
    const r = await inTenant(this.db, org, (db) => db.selectFrom('finished_goods_receipts').selectAll()
      .where('idempotency_key', '=', key).executeTakeFirst());
    return r === undefined ? null : toFinished(r as Row);
  }
}
