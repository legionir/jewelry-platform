/**
 * Inventory — use case ساخت انبار.
 */

import { createWarehouse, type Warehouse } from '../domain/warehouse.js';
import type { Clock, IdGenerator, WarehouseRepository } from './ports.js';

/** وابستگی‌های use case ساخت انبار. */
export interface CreateWarehouseDeps {
  warehouseRepository: WarehouseRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت انبار. */
export interface CreateWarehouseUseCaseInput {
  organizationId: string;
  code: string;
  name: string;
}

/** ساخت انبار با شناسه و زمان تولیدشده. */
export async function createWarehouseUseCase(
  deps: CreateWarehouseDeps,
  input: CreateWarehouseUseCaseInput,
): Promise<Warehouse> {
  const warehouse = createWarehouse({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    name: input.name,
    createdAt: deps.clock.now(),
  });
  return deps.warehouseRepository.create(warehouse);
}