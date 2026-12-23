/**
 * Keifi — پیاده‌سازی Kysely روی جداول trade_templates، trades، deliveries،
 * pos_transactions و repair_orders (migration 015).
 *
 * همهٔ جداول RLS سازمانی دارند؛ هر عملیات داخل withEffectiveTenant با سازمان
 * همان رکورد اجرا می‌شود. متدهای findById امضای اختیاری organizationId دارند تا
 * مسیرهای HTTP بتوانند tenant را از هدر بدهند؛ نبود آن یعنی «بدون tenant» و
 * نتیجه null است (نه نشت بین‌سازمانی).
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import { normalizeKeifiPage } from '../application/pagination.js';
import type { TradeTemplate, TemplateField } from '../domain/trade-template.js';
import type { Trade, TradeStatus } from '../domain/trade.js';
import type { Delivery, DeliveryStatus } from '../domain/delivery.js';
import type { PosItem, PosTransaction, PosTransactionType } from '../domain/pos.js';
import type { RepairOrder, RepairOrderKind, RepairOrderStatus } from '../domain/repair.js';
import type { KeifiListOptions, KeifiPage,
  TradeTemplateRepository, TradeRepository, DeliveryRepository,
  PosTransactionRepository, RepairOrderRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const optDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v));
const json = <T>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined) return fallback;
  return (typeof v === 'string' ? JSON.parse(v) : v) as T;
};

function toTemplate(r: Row): TradeTemplate {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code), title: str(r.title),
    fields: json<readonly TemplateField[]>(r.fields, []), active: Boolean(r.active),
    createdAt: date(r.created_at), updatedAt: date(r.updated_at),
  };
}
function templateValues(t: TradeTemplate): Record<string, unknown> {
  return {
    id: t.id, organization_id: t.organizationId, code: t.code, title: t.title,
    fields: JSON.stringify(t.fields), active: t.active, created_at: t.createdAt, updated_at: t.updatedAt,
  };
}

function toTrade(r: Row): Trade {
  return {
    id: str(r.id), organizationId: str(r.organization_id), templateId: str(r.template_id),
    title: str(r.title), declaredWeightG: str(r.declared_weight_g),
    declaredFineness: Number(r.declared_fineness), confirmedWeightG: optStr(r.confirmed_weight_g),
    confirmedFineness: r.confirmed_fineness === null || r.confirmed_fineness === undefined
      ? null : Number(r.confirmed_fineness),
    status: str(r.status) as TradeStatus, disputeReason: optStr(r.dispute_reason),
    createdByUserId: str(r.created_by_user_id), counterpartyUserId: optStr(r.counterparty_user_id),
    createdAt: date(r.created_at), updatedAt: date(r.updated_at),
  };
}
function tradeValues(t: Trade): Record<string, unknown> {
  return {
    id: t.id, organization_id: t.organizationId, template_id: t.templateId, title: t.title,
    declared_weight_g: t.declaredWeightG, declared_fineness: t.declaredFineness,
    confirmed_weight_g: t.confirmedWeightG, confirmed_fineness: t.confirmedFineness, status: t.status,
    dispute_reason: t.disputeReason, created_by_user_id: t.createdByUserId,
    counterparty_user_id: t.counterpartyUserId, created_at: t.createdAt, updated_at: t.updatedAt,
  };
}

function toDelivery(r: Row): Delivery {
  return {
    id: str(r.id), organizationId: str(r.organization_id), tradeId: str(r.trade_id),
    weightG: str(r.weight_g), fineness: Number(r.fineness), status: str(r.status) as DeliveryStatus,
    deliveredByUserId: str(r.delivered_by_user_id), confirmedByUserId: optStr(r.confirmed_by_user_id),
    createdAt: date(r.created_at), confirmedAt: optDate(r.confirmed_at),
  };
}
function deliveryValues(d: Delivery): Record<string, unknown> {
  return {
    id: d.id, organization_id: d.organizationId, trade_id: d.tradeId, weight_g: d.weightG,
    fineness: d.fineness, status: d.status, delivered_by_user_id: d.deliveredByUserId,
    confirmed_by_user_id: d.confirmedByUserId, created_at: d.createdAt, confirmed_at: d.confirmedAt,
  };
}

function toPos(r: Row): PosTransaction {
  return {
    id: str(r.id), organizationId: str(r.organization_id), type: str(r.type) as PosTransactionType,
    totalAmount: str(r.total_amount), rateSnapshot: str(r.rate_snapshot),
    referenceDocumentId: optStr(r.reference_document_id), items: json<readonly PosItem[]>(r.items, []),
    createdByUserId: str(r.created_by_user_id), createdAt: date(r.created_at),
  };
}
function posValues(t: PosTransaction): Record<string, unknown> {
  return {
    id: t.id, organization_id: t.organizationId, type: t.type, total_amount: t.totalAmount,
    rate_snapshot: t.rateSnapshot, reference_document_id: t.referenceDocumentId,
    items: JSON.stringify(t.items), created_by_user_id: t.createdByUserId, created_at: t.createdAt,
  };
}

function toRepair(r: Row): RepairOrder {
  return {
    id: str(r.id), organizationId: str(r.organization_id), kind: str(r.kind) as RepairOrderKind,
    title: str(r.title), description: str(r.description), weightG: str(r.weight_g),
    fineness: Number(r.fineness), estimatedCost: str(r.estimated_cost),
    status: str(r.status) as RepairOrderStatus, customerId: str(r.customer_id),
    createdAt: date(r.created_at), updatedAt: date(r.updated_at),
  };
}
function repairValues(o: RepairOrder): Record<string, unknown> {
  return {
    id: o.id, organization_id: o.organizationId, kind: o.kind, title: o.title,
    description: o.description, weight_g: o.weightG, fineness: o.fineness,
    estimated_cost: o.estimatedCost, status: o.status, customer_id: o.customerId,
    created_at: o.createdAt, updated_at: o.updatedAt,
  };
}

export class KyselyTradeTemplateRepository implements TradeTemplateRepository {
  constructor(private readonly d: Db) {}

  async create(template: TradeTemplate): Promise<TradeTemplate> {
    await withEffectiveTenant(this.d, template.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('trade_templates')
        .values(templateValues(template) as never).execute();
    });
    return template;
  }

  async findById(id: string, organizationId?: string): Promise<TradeTemplate | null> {
    if (organizationId === undefined) return null;
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('trade_templates').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toTemplate(row as Row);
  }

  async findByCode(organizationId: string, code: string): Promise<TradeTemplate | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('trade_templates').selectAll()
        .where('organization_id', '=', organizationId).where('code', '=', code).executeTakeFirst());
    return row === undefined ? null : toTemplate(row as Row);
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<TradeTemplate>> {
    const { limit, offset } = normalizeKeifiPage(options);
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const rows = await db.selectFrom('trade_templates').selectAll()
        .where('organization_id', '=', organizationId).orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(limit).offset(offset).execute();
      const counted = await db.selectFrom('trade_templates').select((eb) => eb.fn.countAll<string>().as('count'))
        .where('organization_id', '=', organizationId).executeTakeFirst();
      return { items: rows.map((r) => toTemplate(r as Row)), total: Number(counted?.count ?? 0) };
    });
  }

  async update(template: TradeTemplate): Promise<TradeTemplate> {
    await withEffectiveTenant(this.d, template.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = templateValues(template);
      await (trx as unknown as Db).updateTable('trade_templates').set(rest as never)
        .where('id', '=', template.id).execute();
    });
    return template;
  }
}

export class KyselyTradeRepository implements TradeRepository {
  constructor(private readonly d: Db) {}

  async create(trade: Trade): Promise<Trade> {
    await withEffectiveTenant(this.d, trade.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('trades').values(tradeValues(trade) as never).execute();
    });
    return trade;
  }

  async findById(id: string, organizationId?: string): Promise<Trade | null> {
    if (organizationId === undefined) return null;
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('trades').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toTrade(row as Row);
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<Trade>> {
    const { limit, offset } = normalizeKeifiPage(options);
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const rows = await db.selectFrom('trades').selectAll()
        .where('organization_id', '=', organizationId).orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(limit).offset(offset).execute();
      const counted = await db.selectFrom('trades').select((eb) => eb.fn.countAll<string>().as('count'))
        .where('organization_id', '=', organizationId).executeTakeFirst();
      return { items: rows.map((r) => toTrade(r as Row)), total: Number(counted?.count ?? 0) };
    });
  }

  async update(trade: Trade): Promise<Trade> {
    await withEffectiveTenant(this.d, trade.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = tradeValues(trade);
      await (trx as unknown as Db).updateTable('trades').set(rest as never)
        .where('id', '=', trade.id).execute();
    });
    return trade;
  }
}

export class KyselyDeliveryRepository implements DeliveryRepository {
  constructor(private readonly d: Db) {}

  async create(delivery: Delivery): Promise<Delivery> {
    await withEffectiveTenant(this.d, delivery.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('deliveries').values(deliveryValues(delivery) as never).execute();
    });
    return delivery;
  }

  async findById(id: string, organizationId?: string): Promise<Delivery | null> {
    if (organizationId === undefined) return null;
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('deliveries').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toDelivery(row as Row);
  }

  async listByTrade(tradeId: string, organizationId?: string): Promise<Delivery[]> {
    if (organizationId === undefined) return [];
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('deliveries').selectAll()
        .where('trade_id', '=', tradeId).where('organization_id', '=', organizationId)
        .orderBy('created_at', 'asc').execute());
    return rows.map((r) => toDelivery(r as Row));
  }

  async update(delivery: Delivery): Promise<Delivery> {
    await withEffectiveTenant(this.d, delivery.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = deliveryValues(delivery);
      await (trx as unknown as Db).updateTable('deliveries').set(rest as never)
        .where('id', '=', delivery.id).execute();
    });
    return delivery;
  }
}

export class KyselyPosTransactionRepository implements PosTransactionRepository {
  constructor(private readonly d: Db) {}

  async create(transaction: PosTransaction): Promise<PosTransaction> {
    await withEffectiveTenant(this.d, transaction.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('pos_transactions')
        .values(posValues(transaction) as never).execute();
    });
    return transaction;
  }

  async findById(id: string, organizationId?: string): Promise<PosTransaction | null> {
    if (organizationId === undefined) return null;
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('pos_transactions').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toPos(row as Row);
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<PosTransaction>> {
    const { limit, offset } = normalizeKeifiPage(options);
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const rows = await db.selectFrom('pos_transactions').selectAll()
        .where('organization_id', '=', organizationId).orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(limit).offset(offset).execute();
      const counted = await db.selectFrom('pos_transactions').select((eb) => eb.fn.countAll<string>().as('count'))
        .where('organization_id', '=', organizationId).executeTakeFirst();
      return { items: rows.map((r) => toPos(r as Row)), total: Number(counted?.count ?? 0) };
    });
  }
}

export class KyselyRepairOrderRepository implements RepairOrderRepository {
  constructor(private readonly d: Db) {}

  async create(order: RepairOrder): Promise<RepairOrder> {
    await withEffectiveTenant(this.d, order.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('repair_orders').values(repairValues(order) as never).execute();
    });
    return order;
  }

  async findById(id: string, organizationId?: string): Promise<RepairOrder | null> {
    if (organizationId === undefined) return null;
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('repair_orders').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toRepair(row as Row);
  }

  async listByOrganization(organizationId: string, options?: KeifiListOptions): Promise<KeifiPage<RepairOrder>> {
    const { limit, offset } = normalizeKeifiPage(options);
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const rows = await db.selectFrom('repair_orders').selectAll()
        .where('organization_id', '=', organizationId).orderBy('created_at', 'asc').orderBy('id', 'asc')
        .limit(limit).offset(offset).execute();
      const counted = await db.selectFrom('repair_orders').select((eb) => eb.fn.countAll<string>().as('count'))
        .where('organization_id', '=', organizationId).executeTakeFirst();
      return { items: rows.map((r) => toRepair(r as Row)), total: Number(counted?.count ?? 0) };
    });
  }

  async update(order: RepairOrder): Promise<RepairOrder> {
    await withEffectiveTenant(this.d, order.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = repairValues(order);
      await (trx as unknown as Db).updateTable('repair_orders').set(rest as never)
        .where('id', '=', order.id).execute();
    });
    return order;
  }
}
