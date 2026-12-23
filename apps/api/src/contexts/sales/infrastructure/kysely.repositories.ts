/**
 * Sales context — پیاده‌سازی Kysely روی جداول sales_shipments / sales_returns.
 * sales_returns ستون organization_id ندارد و RLS آن از طریق sales_shipments
 * اعمال می‌شود؛ سازمانِ بازگشتی از ردیف محموله خوانده می‌شود.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { SalesShipment, SalesShipmentLine, SalesShipmentStatus } from '../domain/sales-shipment.js';
import type { SalesReturn } from '../domain/sales-return.js';
import type { ListShipmentsOptions, ReturnRepository, ShipmentRepository } from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const date = (v: unknown): Date => new Date(String(v));
const optDate = (v: unknown): Date | null => (v === null || v === undefined ? null : new Date(String(v)));
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

function toShipment(r: Row): SalesShipment {
  const lines = (r.lines ?? []) as SalesShipmentLine[];
  return {
    id: str(r.id), organizationId: str(r.organization_id), buyerOrganizationId: str(r.buyer_organization_id),
    salesOrderId: str(r.sales_order_id), sourcePurchaseOrderId: str(r.source_purchase_order_id),
    code: str(r.code), status: str(r.status) as SalesShipmentStatus, lines,
    totalRial: str(r.total_rial), shippedQuantity: str(r.shipped_quantity),
    returnedQuantity: str(r.returned_quantity), version: Number(r.version), createdAt: date(r.created_at),
    shippedAt: optDate(r.shipped_at), closedAt: optDate(r.closed_at),
    disputeReason: optStr(r.dispute_reason), cancelReason: optStr(r.cancel_reason),
  };
}

function shipmentValues(s: SalesShipment): Record<string, unknown> {
  return {
    id: s.id, organization_id: s.organizationId, buyer_organization_id: s.buyerOrganizationId,
    sales_order_id: s.salesOrderId, source_purchase_order_id: s.sourcePurchaseOrderId,
    code: s.code, status: s.status, lines: JSON.stringify(s.lines), total_rial: s.totalRial,
    shipped_quantity: s.shippedQuantity, returned_quantity: s.returnedQuantity, version: s.version,
    created_at: s.createdAt, shipped_at: s.shippedAt, closed_at: s.closedAt,
    dispute_reason: s.disputeReason, cancel_reason: s.cancelReason,
  };
}

export class KyselyShipmentRepository implements ShipmentRepository {
  constructor(private readonly d: Db) {}

  async create(shipment: SalesShipment): Promise<SalesShipment> {
    await withEffectiveTenant(this.d, shipment.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('sales_shipments')
        .values(shipmentValues(shipment) as never).execute();
    });
    return shipment;
  }

  async save(shipment: SalesShipment): Promise<SalesShipment> {
    await withEffectiveTenant(this.d, shipment.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = shipmentValues(shipment);
      await (trx as unknown as Db).updateTable('sales_shipments').set(rest as never)
        .where('id', '=', shipment.id).execute();
    });
    return shipment;
  }

  async findById(organizationId: string, id: string): Promise<SalesShipment | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('sales_shipments').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toShipment(row as Row);
  }

  async findByCode(organizationId: string, code: string): Promise<SalesShipment | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('sales_shipments').selectAll().where('code', '=', code).executeTakeFirst(),
    );
    return row === undefined ? null : toShipment(row as Row);
  }

  async listByOrganization(
    organizationId: string,
    options: ListShipmentsOptions,
  ): Promise<{ items: SalesShipment[]; total: number }> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let base = db.selectFrom('sales_shipments');
      if (options.status !== undefined) base = base.where('status', '=', options.status);
      if (options.buyerOrganizationId !== undefined) base = base.where('buyer_organization_id', '=', options.buyerOrganizationId);
      if (options.salesOrderId !== undefined) base = base.where('sales_order_id', '=', options.salesOrderId);
      const countRow = await base.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      const total = Number(countRow?.count ?? 0);
      const rows = await base.selectAll().orderBy('created_at', 'asc')
        .limit(options.limit ?? 100).offset(options.offset ?? 0).execute();
      return { items: rows.map((r) => toShipment(r as Row)), total };
    });
  }
}

export class KyselyReturnRepository implements ReturnRepository {
  constructor(private readonly d: Db) {}

  async create(ret: SalesReturn): Promise<SalesReturn> {
    await withEffectiveTenant(this.d, ret.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('sales_returns').values({
        id: ret.id, shipment_id: ret.shipmentId, sales_order_id: ret.salesOrderId, code: ret.code,
        lines: JSON.stringify(ret.lines), total_rial: ret.totalRial, reason: ret.reason,
        returned_at: ret.returnedAt, version: ret.version,
      } as never).execute();
    });
    return ret;
  }

  async listByShipment(organizationId: string, shipmentId: string): Promise<SalesReturn[]> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const rows = await db.selectFrom('sales_returns').selectAll()
        .where('shipment_id', '=', shipmentId).orderBy('returned_at', 'asc').execute();
      return rows.map((r) => {
        const x = r as Row;
        return {
          id: str(x.id), organizationId, shipmentId: str(x.shipment_id), salesOrderId: str(x.sales_order_id),
          code: str(x.code), lines: (x.lines ?? []) as SalesReturn['lines'], totalRial: str(x.total_rial),
          reason: str(x.reason), returnedAt: date(x.returned_at), version: Number(x.version),
        };
      });
    });
  }

  async sumReturnedByLine(organizationId: string, shipmentId: string, lineId: string): Promise<string> {
    const returns = await this.listByShipment(organizationId, shipmentId);
    let total = 0n;
    const scale = 1_000_000n;
    for (const r of returns) {
      for (const l of r.lines) {
        if (l.lineId !== lineId) continue;
        const [w, f = ''] = l.quantity.split('.');
        total += BigInt(w ?? '0') * scale + BigInt(`${f}000000`.slice(0, 6));
      }
    }
    const whole = total / scale;
    const frac = (total % scale).toString().padStart(6, '0').replace(/0+$/, '');
    return frac.length === 0 ? whole.toString() : `${whole}.${frac}`;
  }
}
