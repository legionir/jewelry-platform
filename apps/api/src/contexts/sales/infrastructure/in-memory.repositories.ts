/*
 * Sales context — پیاده‌سازی in-memory repositoryها (تست بدون PostgreSQL).
 * tenant-scoped: فقط رکوردهای همان organizationId برگردانده می‌شوند.
 */

import type { SalesShipment } from '../domain/sales-shipment.js';
import type { SalesReturn } from '../domain/sales-return.js';
import { parseScaledMoney, formatScaledMoney } from '../domain/money.js';
import type {
  ListShipmentsOptions,
  ReturnRepository,
  ShipmentRepository,
} from '../application/ports.js';

/** repository in-memory محموله‌ها. */
export class InMemoryShipmentRepository implements ShipmentRepository {
  private readonly items = new Map<string, SalesShipment>();

  async create(shipment: SalesShipment): Promise<SalesShipment> {
    this.items.set(shipment.id, shipment);
    return shipment;
  }

  async save(shipment: SalesShipment): Promise<SalesShipment> {
    this.items.set(shipment.id, shipment);
    return shipment;
  }

  async findById(organizationId: string, id: string): Promise<SalesShipment | null> {
    const found = this.items.get(id);
    if (found === undefined || found.organizationId !== organizationId) {
      return null;
    }
    return found;
  }

  async findByCode(organizationId: string, code: string): Promise<SalesShipment | null> {
    for (const item of this.items.values()) {
      if (item.organizationId === organizationId && item.code === code) {
        return item;
      }
    }
    return null;
  }

  async listByOrganization(
    organizationId: string,
    options: ListShipmentsOptions,
  ): Promise<{ items: SalesShipment[]; total: number }> {
    let items = [...this.items.values()].filter((s) => s.organizationId === organizationId);
    if (options.status !== undefined) {
      items = items.filter((s) => s.status === options.status);
    }
    if (options.buyerOrganizationId !== undefined) {
      items = items.filter((s) => s.buyerOrganizationId === options.buyerOrganizationId);
    }
    if (options.salesOrderId !== undefined) {
      items = items.filter((s) => s.salesOrderId === options.salesOrderId);
    }
    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const total = items.length;
    const offset = options.offset ?? 0;
    const limit = options.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory مرجوعی‌ها. */
export class InMemoryReturnRepository implements ReturnRepository {
  private readonly items = new Map<string, SalesReturn>();

  async create(ret: SalesReturn): Promise<SalesReturn> {
    this.items.set(ret.id, ret);
    return ret;
  }

  async listByShipment(organizationId: string, shipmentId: string): Promise<SalesReturn[]> {
    return [...this.items.values()].filter(
      (r) => r.organizationId === organizationId && r.shipmentId === shipmentId,
    );
  }

  async sumReturnedByLine(organizationId: string, shipmentId: string, lineId: string): Promise<string> {
    let total = 0n;
    const scale = 1_000_000n;
    for (const r of this.items.values()) {
      if (r.organizationId !== organizationId || r.shipmentId !== shipmentId) {
        continue;
      }
      for (const l of r.lines) {
        if (l.lineId === lineId) {
          const [w, f = ''] = l.quantity.split('.');
          total += BigInt(w ?? '0') * scale + BigInt(`${f}000000`.slice(0, 6));
        }
      }
    }
    void parseScaledMoney;
    void formatScaledMoney;
    const whole = total / scale;
    const frac = (total % scale).toString().padStart(6, '0').replace(/0+$/, '');
    return frac.length === 0 ? whole.toString() : `${whole}.${frac}`;
  }
}
