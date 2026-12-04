/**
 * Inventory — use case «ایجاد موقعیت داخل انبار».
 *
 * جریان: بررسی وجود انبار در سازمان جاری، سپس ساخت موقعیت با
 * اعتبارسنجی دامنه (کد و نام موقعیت).
 */

import { createLocation, type Location } from '../domain/location.js';
import { WarehouseNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, LocationRepository, WarehouseRepository } from './ports.js';

/** وابستگی‌های use case ایجاد موقعیت. */
export interface CreateLocationDeps {
  locationRepository: LocationRepository;
  warehouseRepository: WarehouseRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case ایجاد موقعیت. */
export interface CreateLocationInput {
  organizationId: string;
  warehouseId: string;
  code: string;
  name: string;
}

/** ایجاد موقعیت در انبار متعلق به tenant جاری. */
export async function createLocationUseCase(
  deps: CreateLocationDeps,
  input: CreateLocationInput,
): Promise<Location> {
  const warehouse = await deps.warehouseRepository.findById(input.organizationId, input.warehouseId);
  if (warehouse === null) {
    throw new WarehouseNotFoundError(input.warehouseId);
  }

  const location = createLocation({
    id: deps.idGenerator.generate(),
    warehouseId: warehouse.id,
    code: input.code,
    name: input.name,
    createdAt: deps.clock.now(),
  });
  return deps.locationRepository.create(location);
}
