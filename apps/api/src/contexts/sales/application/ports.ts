/**
 * Sales context — پورت‌های خروجی.
 */

import type { SalesShipment, SalesShipmentStatus } from '../domain/sales-shipment.js';
import type { SalesReturn } from '../domain/sales-return.js';

/** تولید شناسه یکتا. */
export interface IdGenerator {
  generate(): string;
}

/** ساعت. */
export interface Clock {
  now(): Date;
}

/** ساعت سیستمی. */
export const systemClock: Clock = {
  now: () => new Date(),
};

/** uuid پیش‌فرض. */
export const uuidGenerator: IdGenerator = {
  generate: () => crypto.randomUUID(),
};

/** گزینه‌های فهرست محموله. */
export interface ListShipmentsOptions {
  readonly status?: SalesShipmentStatus;
  readonly buyerOrganizationId?: string;
  readonly salesOrderId?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت محموله‌ها (tenant-scoped). */
export interface ShipmentRepository {
  create(shipment: SalesShipment): Promise<SalesShipment>;
  save(shipment: SalesShipment): Promise<SalesShipment>;
  findById(organizationId: string, id: string): Promise<SalesShipment | null>;
  findByCode(organizationId: string, code: string): Promise<SalesShipment | null>;
  listByOrganization(organizationId: string, options: ListShipmentsOptions): Promise<{ items: SalesShipment[]; total: number }>;
}

/** پورت مرجوعی‌ها. */
export interface ReturnRepository {
  create(ret: SalesReturn): Promise<SalesReturn>;
  listByShipment(organizationId: string, shipmentId: string): Promise<SalesReturn[]>;
  sumReturnedByLine(organizationId: string, shipmentId: string, lineId: string): Promise<string>;
}
