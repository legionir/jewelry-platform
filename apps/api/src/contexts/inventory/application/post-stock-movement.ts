/**
 * Inventory — use case «ثبت حرکت موجودی».
 *
 * موجودی لات پس از هر حرکت به‌صورت append-only تغییر می‌کند؛ هیچ movement
 * ویرایش یا حذف نمی‌شود. برای حرکت «out» سطح موجودی لات باید بعد از حرکت
 * منفی نشود، وگرنه InsufficientStockError پرتاب می‌شود.
 */

import {
  createStockMovement,
  type StockMovement,
  type StockMovementReferenceType,
} from '../domain/stock-movement.js';
import { InsufficientStockError, LotNotFoundError } from '../domain/errors.js';
import { formatWeightG, parseWeightG } from '../domain/weight.js';
import type { Clock, IdGenerator, LotRepository, StockMovementRepository } from './ports.js';

/** وابستگی‌های use case ثبت حرکت. */
export interface PostStockMovementDeps {
  stockMovementRepository: StockMovementRepository;
  lotRepository: LotRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case ثبت حرکت. */
export interface PostStockMovementInput {
  organizationId: string;
  lotId: string;
  direction: 'in' | 'out';
  weightG: string;
  reason: 'transfer' | 'issue' | 'return' | 'adjustment' | 'reversal';
  referenceType: StockMovementReferenceType;
  referenceId: string;
  postedBy: string;
  locationId?: string;
}

/** سطح فعلی موجودی فیزیکی یک لات (بدون رزروها). */
export async function currentPhysicalWeightG(
  deps: Pick<PostStockMovementDeps, 'lotRepository' | 'stockMovementRepository'>,
  organizationId: string,
  lotId: string,
): Promise<bigint> {
  const lot = await deps.lotRepository.findById(organizationId, lotId);
  if (lot === null) {
    throw new LotNotFoundError(lotId);
  }
  const movements = await deps.stockMovementRepository.listByLot(organizationId, lot.id);
  let physical = parseWeightG(lot.weightG);
  for (const movement of movements) {
    const weight = parseWeightG(movement.weightG);
    physical += movement.direction === 'in' ? weight : -weight;
  }
  return physical;
}

/** ثبت یک حرکت موجودی؛ موجودی منفی مسدود می‌شود. */
export async function postStockMovement(
  deps: PostStockMovementDeps,
  input: PostStockMovementInput,
): Promise<StockMovement> {
  const lot = await deps.lotRepository.findById(input.organizationId, input.lotId);
  if (lot === null) {
    throw new LotNotFoundError(input.lotId);
  }

  const physical = await currentPhysicalWeightG(
    { lotRepository: deps.lotRepository, stockMovementRepository: deps.stockMovementRepository },
    input.organizationId,
    lot.id,
  );
  const weight = parseWeightG(input.weightG);
  if (input.direction === 'out' && physical - weight < 0n) {
    throw new InsufficientStockError(
      lot.id,
      input.weightG,
      formatWeightG(physical > 0n ? physical : 0n),
    );
  }

  const movement = createStockMovement({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    lotId: lot.id,
    locationId: input.locationId ?? lot.locationId,
    direction: input.direction,
    weightG: input.weightG,
    reason: input.reason,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    postedAt: deps.clock.now(),
    postedBy: input.postedBy,
  });
  return deps.stockMovementRepository.append(movement);
}

