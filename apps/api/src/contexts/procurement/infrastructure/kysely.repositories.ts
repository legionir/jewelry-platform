/**
 * Procurement — پیاده‌سازی Kysely روی جداول rfqs، quotations،
 * purchase_orders (+ purchase_order_receipts)، sales_orders و change_requests.
 *
 * خطوط سند در ستون‌های jsonb نگهداری می‌شوند و تاریخ‌ها به Date تبدیل می‌گردند
 * تا شکل دامنه دقیقاً مثل نسخه in-memory باشد. دسترسی طرف مقابل (تأمین‌کننده/
 * خریدار) با سیاست‌های `procurement_party_access` در migration 038 ممکن شده
 * است؛ مجوزدهی واقعی در لایه مسیرها/use case انجام می‌شود.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { Rfq, RfqLine, RfqStatus } from '../domain/rfq.js';
import type { Quotation, QuotationLine, QuotationStatus } from '../domain/quotation.js';
import type {
  PurchaseOrder, PurchaseOrderLine, PurchaseOrderReceipt, PurchaseOrderStatus,
} from '../domain/purchase-order.js';
import type { SalesOrder, SalesOrderLine, SalesOrderStatus } from '../domain/sales-order.js';
import type { ChangeRequest, ChangeRequestLine, ChangeRequestStatus } from '../domain/change-request.js';
import type {
  ChangeRequestRepository, ListChangeRequestsOptions, ListPurchaseOrdersOptions, ListQuotationsOptions,
  ListRfqsOptions, ListSalesOrdersOptions, PurchaseOrderRepository, QuotationRepository, RfqRepository,
  SalesOrderRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const optDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v));
const jsonLines = <T>(v: unknown): readonly T[] => {
  const parsed = typeof v === 'string' ? JSON.parse(v) : v;
  return (parsed ?? []) as T[];
};

function toRfq(r: Row): Rfq {
  return {
    id: str(r.id), organizationId: str(r.organization_id), sourceOrganizationId: str(r.source_organization_id),
    code: str(r.code), status: str(r.status) as RfqStatus, requestedDeliveryDate: optDate(r.requested_delivery_date),
    notes: optStr(r.notes), lines: jsonLines<RfqLine>(r.lines), createdAt: date(r.created_at),
    submittedAt: optDate(r.submitted_at), closedAt: optDate(r.closed_at), cancelReason: optStr(r.cancel_reason),
  };
}
function rfqValues(rfq: Rfq): Record<string, unknown> {
  return {
    id: rfq.id, organization_id: rfq.organizationId, source_organization_id: rfq.sourceOrganizationId,
    code: rfq.code, status: rfq.status, requested_delivery_date: rfq.requestedDeliveryDate, notes: rfq.notes,
    lines: JSON.stringify(rfq.lines), created_at: rfq.createdAt, submitted_at: rfq.submittedAt,
    closed_at: rfq.closedAt, cancel_reason: rfq.cancelReason,
  };
}

export class KyselyRfqRepository implements RfqRepository {
  constructor(private readonly d: Db) {}
  async create(rfq: Rfq): Promise<Rfq> {
    await withEffectiveTenant(this.d, rfq.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('rfqs').values(rfqValues(rfq) as never).execute();
    });
    return rfq;
  }
  async save(rfq: Rfq): Promise<Rfq> {
    await withEffectiveTenant(this.d, rfq.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = rfqValues(rfq);
      await (trx as unknown as Db).updateTable('rfqs').set(rest as never).where('id', '=', rfq.id).execute();
    });
    return rfq;
  }
  async findById(organizationId: string, id: string): Promise<Rfq | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('rfqs').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toRfq(row as Row);
  }
  async findByIdAsParty(partyOrganizationId: string, id: string): Promise<Rfq | null> {
    return this.findById(partyOrganizationId, id);
  }
  async findByCode(organizationId: string, code: string): Promise<Rfq | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('rfqs').selectAll().where('code', '=', code).executeTakeFirst());
    return row === undefined ? null : toRfq(row as Row);
  }
  async listByOrganization(
    organizationId: string, options: ListRfqsOptions,
  ): Promise<{ items: Rfq[]; total: number }> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let base = db.selectFrom('rfqs');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.sourceOrganizationId !== undefined) {
        base = base.where('source_organization_id', '=', options.sourceOrganizationId);
      }
      const countRow = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((r) => toRfq(r as Row)), total: Number(countRow?.count ?? 0) };
    });
  }
}

function toQuotation(r: Row): Quotation {
  return {
    id: str(r.id), organizationId: str(r.organization_id), rfqId: str(r.rfq_id),
    buyerOrganizationId: str(r.buyer_organization_id), code: str(r.code), status: str(r.status) as QuotationStatus,
    validUntil: optDate(r.valid_until), terms: optStr(r.terms), lines: jsonLines<QuotationLine>(r.lines),
    totalRial: str(r.total_rial), createdAt: date(r.created_at), issuedAt: optDate(r.issued_at),
    decidedAt: optDate(r.decided_at), decisionNote: optStr(r.decision_note),
  };
}
function quotationValues(q: Quotation): Record<string, unknown> {
  return {
    id: q.id, organization_id: q.organizationId, rfq_id: q.rfqId, buyer_organization_id: q.buyerOrganizationId,
    code: q.code, status: q.status, valid_until: q.validUntil, terms: q.terms, lines: JSON.stringify(q.lines),
    total_rial: q.totalRial, created_at: q.createdAt, issued_at: q.issuedAt, decided_at: q.decidedAt,
    decision_note: q.decisionNote,
  };
}

export class KyselyQuotationRepository implements QuotationRepository {
  constructor(private readonly d: Db) {}
  async create(q: Quotation): Promise<Quotation> {
    await withEffectiveTenant(this.d, q.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('quotations').values(quotationValues(q) as never).execute();
    });
    return q;
  }
  async save(q: Quotation): Promise<Quotation> {
    await withEffectiveTenant(this.d, q.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = quotationValues(q);
      await (trx as unknown as Db).updateTable('quotations').set(rest as never).where('id', '=', q.id).execute();
    });
    return q;
  }
  async findById(organizationId: string, id: string): Promise<Quotation | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('quotations').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toQuotation(row as Row);
  }
  async findByIdAsParty(partyOrganizationId: string, id: string): Promise<Quotation | null> {
    return this.findById(partyOrganizationId, id);
  }
  async findByCode(organizationId: string, code: string): Promise<Quotation | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('quotations').selectAll().where('code', '=', code).executeTakeFirst());
    return row === undefined ? null : toQuotation(row as Row);
  }
  async listByOrganization(
    organizationId: string, options: ListQuotationsOptions,
  ): Promise<{ items: Quotation[]; total: number }> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let base = db.selectFrom('quotations');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.rfqId !== undefined) base = base.where('rfq_id', '=', options.rfqId);
      const countRow = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((r) => toQuotation(r as Row)), total: Number(countRow?.count ?? 0) };
    });
  }
}

function toPurchaseOrder(r: Row, receipts: readonly PurchaseOrderReceipt[], received: string, returned: string): PurchaseOrder {
  return {
    id: str(r.id), organizationId: str(r.organization_id), supplierOrganizationId: str(r.supplier_organization_id),
    code: str(r.code), status: str(r.status) as PurchaseOrderStatus, sourceQuotationId: optStr(r.source_quotation_id),
    sourceRfqId: optStr(r.source_rfq_id), expectedDeliveryDate: optDate(r.expected_delivery_date),
    notes: optStr(r.notes), lines: jsonLines<PurchaseOrderLine>(r.lines), totalRial: str(r.total_rial),
    receivedQuantity: received, returnedQuantity: returned, receipts, version: Number(r.version),
    createdAt: date(r.created_at), submittedAt: optDate(r.submitted_at), acceptedAt: optDate(r.accepted_at),
    closedAt: optDate(r.closed_at), rejectReason: optStr(r.reject_reason), cancelReason: optStr(r.cancel_reason),
  };
}
function receiptRow(poId: string, rc: PurchaseOrderReceipt): Record<string, unknown> {
  return {
    purchase_order_id: poId, receipt_id: rc.receiptId, line_id: rc.lineId, sku_id: rc.skuId,
    quantity: rc.quantity, unit_price_rial: rc.unitPriceRial, total_rial: rc.totalRial,
    received_at: rc.receivedAt, notes: rc.notes, source_receipt_id: rc.sourceReceiptId ?? null,
  };
}
function toReceipt(r: Row): PurchaseOrderReceipt {
  return {
    receiptId: str(r.receipt_id), lineId: str(r.line_id), skuId: str(r.sku_id), quantity: str(r.quantity),
    unitPriceRial: str(r.unit_price_rial), totalRial: str(r.total_rial), receivedAt: date(r.received_at),
    notes: optStr(r.notes), sourceReceiptId: optStr(r.source_receipt_id),
  };
}
function poValues(o: PurchaseOrder): Record<string, unknown> {
  return {
    id: o.id, organization_id: o.organizationId, supplier_organization_id: o.supplierOrganizationId,
    code: o.code, status: o.status, source_quotation_id: o.sourceQuotationId, source_rfq_id: o.sourceRfqId,
    expected_delivery_date: o.expectedDeliveryDate, notes: o.notes, lines: JSON.stringify(o.lines),
    total_rial: o.totalRial, version: o.version, created_at: o.createdAt, submitted_at: o.submittedAt,
    accepted_at: o.acceptedAt, closed_at: o.closedAt, reject_reason: o.rejectReason, cancel_reason: o.cancelReason,
  };
}

export class KyselyPurchaseOrderRepository implements PurchaseOrderRepository {
  constructor(private readonly d: Db) {}

  private async hydrate(db: Db, rows: readonly Row[]): Promise<PurchaseOrder[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => str(r.id));
    const receipts = await db.selectFrom('purchase_order_receipts').selectAll()
      .where('purchase_order_id', 'in', ids).orderBy('received_at', 'asc').execute();
    return rows.map((r) => {
      const own = (receipts as Row[]).filter((rc) => String(rc.purchase_order_id) === str(r.id)).map(toReceipt);
      return toPurchaseOrder(r, own, str(r.received_quantity ?? '0'), str(r.returned_quantity ?? '0'));
    });
  }

  async create(order: PurchaseOrder): Promise<PurchaseOrder> {
    await withEffectiveTenant(this.d, order.organizationId, async (trx) => {
      const db = trx as unknown as Db;
      await db.insertInto('purchase_orders').values({
        ...poValues(order), received_quantity: order.receivedQuantity, returned_quantity: order.returnedQuantity,
      } as never).execute();
      if (order.receipts.length > 0) {
        await db.insertInto('purchase_order_receipts')
          .values(order.receipts.map((rc) => receiptRow(order.id, rc)) as never).execute();
      }
    });
    return order;
  }

  async save(order: PurchaseOrder): Promise<PurchaseOrder> {
    await withEffectiveTenant(this.d, order.organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = poValues(order);
      await db.updateTable('purchase_orders').set({
        ...rest, received_quantity: order.receivedQuantity, returned_quantity: order.returnedQuantity,
      } as never).where('id', '=', order.id).execute();
      await db.deleteFrom('purchase_order_receipts').where('purchase_order_id', '=', order.id).execute();
      if (order.receipts.length > 0) {
        await db.insertInto('purchase_order_receipts')
          .values(order.receipts.map((rc) => receiptRow(order.id, rc)) as never).execute();
      }
    });
    return order;
  }

  async findById(organizationId: string, id: string): Promise<PurchaseOrder | null> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const row = await db.selectFrom('purchase_orders').selectAll().where('id', '=', id).executeTakeFirst();
      if (row === undefined) return null;
      const [order] = await this.hydrate(db, [row as Row]);
      return order ?? null;
    });
  }

  async findByCode(organizationId: string, code: string): Promise<PurchaseOrder | null> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const row = await db.selectFrom('purchase_orders').selectAll().where('code', '=', code).executeTakeFirst();
      if (row === undefined) return null;
      const [order] = await this.hydrate(db, [row as Row]);
      return order ?? null;
    });
  }

  async listByOrganization(
    organizationId: string, options: ListPurchaseOrdersOptions,
  ): Promise<{ items: PurchaseOrder[]; total: number }> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let base = db.selectFrom('purchase_orders');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.supplierOrganizationId !== undefined) {
        base = base.where('supplier_organization_id', '=', options.supplierOrganizationId);
      }
      const countRow = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: await this.hydrate(db, rows as Row[]), total: Number(countRow?.count ?? 0) };
    });
  }
}

function toSalesOrder(r: Row): SalesOrder {
  return {
    id: str(r.id), organizationId: str(r.organization_id), buyerOrganizationId: str(r.buyer_organization_id),
    code: str(r.code), status: str(r.status) as SalesOrderStatus, sourcePurchaseOrderId: str(r.source_purchase_order_id),
    sourceQuotationId: optStr(r.source_quotation_id), sourceRfqId: optStr(r.source_rfq_id),
    expectedDeliveryDate: optDate(r.expected_delivery_date), notes: optStr(r.notes),
    lines: jsonLines<SalesOrderLine>(r.lines), totalRial: str(r.total_rial), version: Number(r.version),
    createdAt: date(r.created_at), submittedAt: optDate(r.submitted_at), acceptedAt: optDate(r.accepted_at),
    closedAt: optDate(r.closed_at), rejectReason: optStr(r.reject_reason), cancelReason: optStr(r.cancel_reason),
  };
}
function salesOrderValues(o: SalesOrder): Record<string, unknown> {
  return {
    id: o.id, organization_id: o.organizationId, buyer_organization_id: o.buyerOrganizationId, code: o.code,
    status: o.status, source_purchase_order_id: o.sourcePurchaseOrderId, source_quotation_id: o.sourceQuotationId,
    source_rfq_id: o.sourceRfqId, expected_delivery_date: o.expectedDeliveryDate, notes: o.notes,
    lines: JSON.stringify(o.lines), total_rial: o.totalRial, version: o.version, created_at: o.createdAt,
    submitted_at: o.submittedAt, accepted_at: o.acceptedAt, closed_at: o.closedAt,
    reject_reason: o.rejectReason, cancel_reason: o.cancelReason,
  };
}

export class KyselySalesOrderRepository implements SalesOrderRepository {
  constructor(private readonly d: Db) {}
  async create(o: SalesOrder): Promise<SalesOrder> {
    await withEffectiveTenant(this.d, o.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('sales_orders').values(salesOrderValues(o) as never).execute();
    });
    return o;
  }
  async save(o: SalesOrder): Promise<SalesOrder> {
    await withEffectiveTenant(this.d, o.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = salesOrderValues(o);
      await (trx as unknown as Db).updateTable('sales_orders').set(rest as never).where('id', '=', o.id).execute();
    });
    return o;
  }
  async findById(organizationId: string, id: string): Promise<SalesOrder | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('sales_orders').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toSalesOrder(row as Row);
  }
  async findBySourcePurchaseOrderId(organizationId: string, sourcePurchaseOrderId: string): Promise<SalesOrder | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('sales_orders').selectAll()
        .where('source_purchase_order_id', '=', sourcePurchaseOrderId).executeTakeFirst());
    return row === undefined ? null : toSalesOrder(row as Row);
  }
  async listByOrganization(
    organizationId: string, options: ListSalesOrdersOptions,
  ): Promise<{ items: SalesOrder[]; total: number }> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let base = db.selectFrom('sales_orders');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.buyerOrganizationId !== undefined) {
        base = base.where('buyer_organization_id', '=', options.buyerOrganizationId);
      }
      const countRow = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((r) => toSalesOrder(r as Row)), total: Number(countRow?.count ?? 0) };
    });
  }
}

function toChangeRequest(r: Row): ChangeRequest {
  return {
    id: str(r.id), organizationId: str(r.organization_id), purchaseOrderId: str(r.purchase_order_id),
    reason: str(r.reason), lines: jsonLines<ChangeRequestLine>(r.lines),
    status: str(r.status) as ChangeRequestStatus, createdAt: date(r.created_at),
    decidedAt: optDate(r.decided_at), decisionNote: optStr(r.decision_note),
  };
}
function crValues(c: ChangeRequest): Record<string, unknown> {
  return {
    id: c.id, organization_id: c.organizationId, purchase_order_id: c.purchaseOrderId, reason: c.reason,
    lines: JSON.stringify(c.lines), status: c.status, created_at: c.createdAt, decided_at: c.decidedAt,
    decision_note: c.decisionNote,
  };
}

export class KyselyChangeRequestRepository implements ChangeRequestRepository {
  constructor(private readonly d: Db) {}
  async create(c: ChangeRequest): Promise<ChangeRequest> {
    await withEffectiveTenant(this.d, c.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('change_requests').values(crValues(c) as never).execute();
    });
    return c;
  }
  async save(c: ChangeRequest): Promise<ChangeRequest> {
    await withEffectiveTenant(this.d, c.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = crValues(c);
      await (trx as unknown as Db).updateTable('change_requests').set(rest as never).where('id', '=', c.id).execute();
    });
    return c;
  }
  async findById(organizationId: string, id: string): Promise<ChangeRequest | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('change_requests').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toChangeRequest(row as Row);
  }
  async listByOrganization(
    organizationId: string, options: ListChangeRequestsOptions,
  ): Promise<{ items: ChangeRequest[]; total: number }> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let base = db.selectFrom('change_requests');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.purchaseOrderId !== undefined) base = base.where('purchase_order_id', '=', options.purchaseOrderId);
      const countRow = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const rows = await base.selectAll().orderBy('created_at', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((r) => toChangeRequest(r as Row)), total: Number(countRow?.count ?? 0) };
    });
  }
}
