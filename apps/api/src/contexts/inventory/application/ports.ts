/**
 * Inventory context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { Warehouse } from '../domain/warehouse.js';
import type { Location } from '../domain/location.js';
import type { Lot } from '../domain/lot.js';
import type { Reservation } from '../domain/reservation.js';
import type { StockMovement } from '../domain/stock-movement.js';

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

/** پورت دسترسی به انبارها. */
export interface WarehouseRepository {
  create(warehouse: Warehouse): Promise<Warehouse>;
  findById(organizationId: string, id: string): Promise<Warehouse | null>;
  listByOrganization(organizationId: string): Promise<Warehouse[]>;
}

/** پورت دسترسی به موقعیت‌ها. */
export interface LocationRepository {
  create(location: Location): Promise<Location>;
  findById(id: string): Promise<Location | null>;
  listByWarehouse(warehouseId: string): Promise<Location[]>;
}

/** پورت دسترسی به لات‌ها. */
export interface LotRepository {
  create(lot: Lot): Promise<Lot>;
  findById(organizationId: string, id: string): Promise<Lot | null>;
}

/** پورت دسترسی به رزروها. */
export interface ReservationRepository {
  create(reservation: Reservation): Promise<Reservation>;
  findById(organizationId: string, id: string): Promise<Reservation | null>;
  listActiveByLot(organizationId: string, lotId: string): Promise<Reservation[]>;
  save(reservation: Reservation): Promise<Reservation>;
}

/** پورت دسترسی به حرکات موجودی (append-only). */
export interface StockMovementRepository {
  /** ثبت حرکت جدید (append). */
  append(movement: StockMovement): Promise<StockMovement>;
  /** یافتن حرکت با شناسه. */
  findById(organizationId: string, id: string): Promise<StockMovement | null>;
  /** فهرست حرکات یک لات (قدیمی‌ترین اول). */
  listByLot(organizationId: string, lotId: string): Promise<StockMovement[]>;
  /** فهرست همه حرکات معکوس‌شده یک movement. */
  listReversalsOf(organizationId: string, originalId: string): Promise<StockMovement[]>;
}