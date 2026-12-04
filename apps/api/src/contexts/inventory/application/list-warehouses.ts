/**
 * Inventory — use case «فهرست انبارهای سازمان».
 */

import type { Warehouse } from '../domain/warehouse.js';
import type { WarehouseRepository } from './ports.js';

/** وابستگی‌های use case فهرست انبارها. */
export interface ListWarehousesDeps {
  warehouseRepository: WarehouseRepository;
}

/** ورودی use case فهرست انبارها. */
export interface ListWarehousesInput {
  organizationId: string;
}

/** فهرست انبارهای tenant جاری (قدیمی‌ترین ابتدا). */
export async function listWarehouses(
  deps: ListWarehousesDeps,
  input: ListWarehousesInput,
): Promise<Warehouse[]> {
  return deps.warehouseRepository.listByOrganization(input.organizationId);
}
