/**
 * Inventory — use case «ایجاد لات».
 *
 * جریان: بررسی وجود موقعیت در tenant جاری، سپس ساخت لات با اعتبارسنجی
 * منبع (sku یا metalAccount)، وزن (string، حداکثر ۶ رقم اعشار) و عیار.
 */

import { createLot, type Lot } from '../domain/lot.js';
import { LocationNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, LocationRepository, LotRepository } from './ports.js';

/** وابستگی‌های use case ایجاد لات. */
export interface CreateLotDeps {
  lotRepository: LotRepository;
  locationRepository: LocationRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case ایجاد لات. */
export interface CreateLotInput {
  organizationId: string;
  locationId: string;
  weightG: string;
  fineness: number;
  skuId?: string;
  metalAccountId?: string;
}

/** ایجاد لات در موقعیت متعلق به tenant جاری. */
export async function createLotUseCase(
  deps: CreateLotDeps,
  input: CreateLotInput,
): Promise<Lot> {
  const location = await deps.locationRepository.findById(input.locationId);
  if (location === null) {
    throw new LocationNotFoundError(input.locationId);
  }

  const lot = createLot({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    ...(input.skuId !== undefined ? { skuId: input.skuId } : {}),
    ...(input.metalAccountId !== undefined ? { metalAccountId: input.metalAccountId } : {}),
    locationId: location.id,
    weightG: input.weightG,
    fineness: input.fineness,
    createdAt: deps.clock.now(),
  });
  return deps.lotRepository.create(lot);
}
