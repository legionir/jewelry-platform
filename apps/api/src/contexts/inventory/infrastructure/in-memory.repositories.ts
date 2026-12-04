/**
 * Inventory context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند. دفتر حرکات append-only است:
 * فقط append و خواندن وجود دارد؛ هیچ update/delete در آن نیست.
 */

import type { Warehouse } from '../domain/warehouse.js';
import type { Location } from '../domain/location.js';
import type { Lot } from '../domain/lot.js';
import type { Reservation } from '../domain/reservation.js';
import type { StockMovement } from '../domain/stock-movement.js';
import type {
  LocationRepository,
  LotRepository,
  ReservationRepository,
  StockMovementRepository,
  WarehouseRepository,
} from '../application/ports.js';

/** repository in-memory انبارها (tenant-scoped). */
export class InMemoryWarehouseRepository implements WarehouseRepository {
  private readonly warehouses = new Map<string, Warehouse>();

  async create(warehouse: Warehouse): Promise<Warehouse> {
    this.warehouses.set(warehouse.id, warehouse);
    return warehouse;
  }

  async findById(organizationId: string, id: string): Promise<Warehouse | null> {
    const warehouse = this.warehouses.get(id);
    if (warehouse === undefined || warehouse.organizationId !== organizationId) {
      return null;
    }
    return warehouse;
  }

  async listByOrganization(organizationId: string): Promise<Warehouse[]> {
    return [...this.warehouses.values()]
      .filter((warehouse) => warehouse.organizationId === organizationId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}

/** repository in-memory موقعیت‌ها (scoped به انبار). */
export class InMemoryLocationRepository implements LocationRepository {
  private readonly locations = new Map<string, Location>();

  async create(location: Location): Promise<Location> {
    this.locations.set(location.id, location);
    return location;
  }

  async findById(id: string): Promise<Location | null> {
    const location = this.locations.get(id);
    if (location === undefined) {
      return null;
    }
    return location;
  }

  async listByWarehouse(warehouseId: string): Promise<Location[]> {
    return [...this.locations.values()]
      .filter((location) => location.warehouseId === warehouseId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}

/** repository in-memory لات‌ها (tenant-scoped). */
export class InMemoryLotRepository implements LotRepository {
  private readonly lots = new Map<string, Lot>();

  async create(lot: Lot): Promise<Lot> {
    this.lots.set(lot.id, lot);
    return lot;
  }

  async findById(organizationId: string, id: string): Promise<Lot | null> {
    const lot = this.lots.get(id);
    if (lot === undefined || lot.organizationId !== organizationId) {
      return null;
    }
    return lot;
  }
}

/** repository in-memory رزروها (tenant-scoped). */
export class InMemoryReservationRepository implements ReservationRepository {
  private readonly reservations = new Map<string, Reservation>();

  async create(reservation: Reservation): Promise<Reservation> {
    this.reservations.set(reservation.id, reservation);
    return reservation;
  }

  async findById(organizationId: string, id: string): Promise<Reservation | null> {
    const reservation = this.reservations.get(id);
    if (reservation === undefined || reservation.organizationId !== organizationId) {
      return null;
    }
    return reservation;
  }

  async listActiveByLot(organizationId: string, lotId: string): Promise<Reservation[]> {
    return [...this.reservations.values()]
      .filter(
        (reservation) =>
          reservation.organizationId === organizationId &&
          reservation.lotId === lotId &&
          reservation.status === 'active',
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async save(reservation: Reservation): Promise<Reservation> {
    this.reservations.set(reservation.id, reservation);
    return reservation;
  }
}

/** repository in-memory دفتر حرکات — append-only. */
export class InMemoryStockMovementRepository implements StockMovementRepository {
  // دفتر append-only: ردیف‌ها در آرایه نگه داشته می‌شوند تا شناسهٔ تکراری
  // (مثلاً دو IdGenerator مستقل در تست‌ها) ردیف موجود را بازنویسی نکند.
  readonly #movements: StockMovement[] = [];

  // متدها به‌صورت own property تعریف می‌شوند تا آزمون append-only
  // (فقط append و خواندن‌ها) سطح عمومی repository را ببیند.
  append = (movement: StockMovement): Promise<StockMovement> => {
    this.#movements.push(movement);
    return Promise.resolve(movement);
  };

  findById = (organizationId: string, id: string): Promise<StockMovement | null> => {
    const movement = this.#movements.find(
      (entry) => entry.organizationId === organizationId && entry.id === id,
    );
    return Promise.resolve(movement ?? null);
  };

  listByLot = (organizationId: string, lotId: string): Promise<StockMovement[]> => {
    const movements = this.#movements
      .filter((movement) => movement.organizationId === organizationId && movement.lotId === lotId)
      .sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime());
    return Promise.resolve(movements);
  };

  listReversalsOf = (organizationId: string, originalId: string): Promise<StockMovement[]> => {
    const reversals = this.#movements.filter(
      (movement) => movement.organizationId === organizationId && movement.reversalOfId === originalId,
    );
    return Promise.resolve(reversals);
  };
}
