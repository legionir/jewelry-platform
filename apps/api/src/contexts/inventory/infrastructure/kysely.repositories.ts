/**
 * Inventory — پیاده‌سازی Kysely روی جداول warehouses، locations، lots،
 * reservations و stock_movements. `locations` ستون organization_id ندارد و
 * RLS آن از طریق warehouses اعمال می‌شود؛ سازمان از context درخواست می‌آید.
 * stock_movements دفتر append-only است.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { Warehouse } from '../domain/warehouse.js';
import type { Location } from '../domain/location.js';
import type { Lot, LotSource } from '../domain/lot.js';
import type { Reservation, ReservationStatus, ReservationReferenceType } from '../domain/reservation.js';
import type {
  StockMovement, StockMovementDirection, StockMovementReason, StockMovementReferenceType,
} from '../domain/stock-movement.js';
import type {
  WarehouseRepository, LocationRepository, LotRepository, ReservationRepository, StockMovementRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const date = (v: unknown): Date => new Date(String(v));
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

function toWarehouse(r: Row): Warehouse {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code), name: str(r.name),
    isActive: Boolean(r.is_active), createdAt: date(r.created_at),
  };
}
function toLocation(r: Row): Location {
  return { id: str(r.id), warehouseId: str(r.warehouse_id), code: str(r.code), name: str(r.name), createdAt: date(r.created_at) };
}
function toLot(r: Row): Lot {
  return {
    id: str(r.id), organizationId: str(r.organization_id), sourceType: str(r.source_type) as LotSource,
    sourceId: str(r.source_id), locationId: str(r.location_id), weightG: str(r.weight_g),
    fineness: Number(r.fineness), createdAt: date(r.created_at),
  };
}
function toReservation(r: Row): Reservation {
  return {
    id: str(r.id), organizationId: str(r.organization_id), lotId: str(r.lot_id), weightG: str(r.weight_g),
    referenceType: str(r.reference_type) as ReservationReferenceType, referenceId: str(r.reference_id),
    status: str(r.status) as ReservationStatus, createdAt: date(r.created_at),
  };
}
function toMovement(r: Row): StockMovement {
  return {
    id: str(r.id), organizationId: str(r.organization_id), lotId: str(r.lot_id), locationId: str(r.location_id),
    direction: str(r.direction) as StockMovementDirection, weightG: str(r.weight_g),
    reason: str(r.reason) as StockMovementReason, referenceType: str(r.reference_type) as StockMovementReferenceType,
    referenceId: str(r.reference_id), reversalOfId: optStr(r.reversal_of_id), postedAt: date(r.posted_at),
    postedBy: str(r.posted_by), createdAt: date(r.created_at),
  };
}

export class KyselyWarehouseRepository implements WarehouseRepository {
  constructor(private readonly d: Db) {}
  async create(w: Warehouse): Promise<Warehouse> {
    await withEffectiveTenant(this.d, w.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('warehouses').values({
        id: w.id, organization_id: w.organizationId, code: w.code, name: w.name,
        is_active: w.isActive, created_at: w.createdAt,
      } as never).execute();
    });
    return w;
  }
  async findById(organizationId: string, id: string): Promise<Warehouse | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('warehouses').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toWarehouse(row as Row);
  }
  async listByOrganization(organizationId: string): Promise<Warehouse[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('warehouses').selectAll().orderBy('created_at', 'asc').execute());
    return rows.map((r) => toWarehouse(r as Row));
  }
}

export class KyselyInventoryLocationRepository implements LocationRepository {
  constructor(private readonly d: Db) {}
  async create(location: Location): Promise<Location> {
    await withEffectiveTenant(this.d, null, async (trx) => {
      await (trx as unknown as Db).insertInto('locations').values({
        id: location.id, warehouse_id: location.warehouseId, code: location.code,
        name: location.name, created_at: location.createdAt,
      } as never).execute();
    });
    return location;
  }
  async findById(id: string): Promise<Location | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx) =>
      (trx as unknown as Db).selectFrom('locations').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toLocation(row as Row);
  }
  async listByWarehouse(warehouseId: string): Promise<Location[]> {
    const rows = await withEffectiveTenant(this.d, null, async (trx) =>
      (trx as unknown as Db).selectFrom('locations').selectAll()
        .where('warehouse_id', '=', warehouseId).orderBy('created_at', 'asc').execute());
    return rows.map((r) => toLocation(r as Row));
  }
}

export class KyselyLotRepository implements LotRepository {
  constructor(private readonly d: Db) {}
  async create(lot: Lot): Promise<Lot> {
    await withEffectiveTenant(this.d, lot.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('lots').values({
        id: lot.id, organization_id: lot.organizationId, source_type: lot.sourceType, source_id: lot.sourceId,
        location_id: lot.locationId, weight_g: lot.weightG, fineness: lot.fineness, created_at: lot.createdAt,
      } as never).execute();
    });
    return lot;
  }
  async findById(organizationId: string, id: string): Promise<Lot | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('lots').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toLot(row as Row);
  }
}

export class KyselyReservationRepository implements ReservationRepository {
  constructor(private readonly d: Db) {}
  async create(reservation: Reservation): Promise<Reservation> {
    await withEffectiveTenant(this.d, reservation.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('reservations').values({
        id: reservation.id, organization_id: reservation.organizationId, lot_id: reservation.lotId,
        weight_g: reservation.weightG, reference_type: reservation.referenceType,
        reference_id: reservation.referenceId, status: reservation.status, created_at: reservation.createdAt,
      } as never).execute();
    });
    return reservation;
  }
  async save(reservation: Reservation): Promise<Reservation> {
    await withEffectiveTenant(this.d, reservation.organizationId, async (trx) => {
      await (trx as unknown as Db).updateTable('reservations').set({ status: reservation.status } as never)
        .where('id', '=', reservation.id).execute();
    });
    return reservation;
  }
  async findById(organizationId: string, id: string): Promise<Reservation | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('reservations').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toReservation(row as Row);
  }
  async listActiveByLot(organizationId: string, lotId: string): Promise<Reservation[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('reservations').selectAll()
        .where('lot_id', '=', lotId).where('status', '=', 'active').orderBy('created_at', 'asc').execute());
    return rows.map((r) => toReservation(r as Row));
  }
}

export class KyselyStockMovementRepository implements StockMovementRepository {
  constructor(private readonly d: Db) {}
  async append(movement: StockMovement): Promise<StockMovement> {
    await withEffectiveTenant(this.d, movement.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('stock_movements').values({
        id: movement.id, organization_id: movement.organizationId, lot_id: movement.lotId,
        location_id: movement.locationId, direction: movement.direction, weight_g: movement.weightG,
        reason: movement.reason, reference_type: movement.referenceType, reference_id: movement.referenceId,
        reversal_of_id: movement.reversalOfId, posted_at: movement.postedAt,
        posted_by: movement.postedBy, created_at: movement.createdAt,
      } as never).execute();
    });
    return movement;
  }
  async findById(organizationId: string, id: string): Promise<StockMovement | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('stock_movements').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toMovement(row as Row);
  }
  async listByLot(organizationId: string, lotId: string): Promise<StockMovement[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('stock_movements').selectAll()
        .where('lot_id', '=', lotId).orderBy('posted_at', 'asc').execute());
    return rows.map((r) => toMovement(r as Row));
  }
  async listReversalsOf(organizationId: string, originalId: string): Promise<StockMovement[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('stock_movements').selectAll()
        .where('reversal_of_id', '=', originalId).orderBy('posted_at', 'asc').execute());
    return rows.map((r) => toMovement(r as Row));
  }
}
