/**
 * Inventory — use case «انتقال موجودی بین دو لات».
 *
 * انتقال = یک حرکت «out» از لات مبدأ + یک حرکت «in» به لات مقصد.
 * موجودی مبدأ پس از انتقال نمی‌تواند منفی شود (InsufficientStockError).
 */

import {
  createStockMovement,
  type StockMovement,
  type StockMovementReferenceType,
} from '../domain/stock-movement.js';
import { InsufficientStockError, InventoryError, LotNotFoundError } from '../domain/errors.js';
import { formatWeightG, parseWeightG } from '../domain/weight.js';
import type { Clock, IdGenerator, LotRepository, StockMovementRepository } from './ports.js';

/** وابستگی‌های use case انتقال. */
export interface TransferStockDeps {
  stockMovementRepository: StockMovementRepository;
  lotRepository: LotRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case انتقال. */
export interface TransferStockInput {
  organizationId: string;
  fromLotId: string;
  toLotId: string;
  weightG: string;
  referenceType: StockMovementReferenceType;
  referenceId: string;
  postedBy: string;
}

/** انتقال موجودی از لات مبدأ به لات مقصد. */
export async function transferStock(
  deps: TransferStockDeps,
  input: TransferStockInput,
): Promise<{ from: StockMovement; to: StockMovement }> {
  if (input.fromLotId === input.toLotId) {
    throw new InventoryError(
      'INVALID_TRANSFER',
      'لات مبدأ و مقصد باید متفاوت باشند.',
    );
  }

  const fromLot = await deps.lotRepository.findById(input.organizationId, input.fromLotId);
  if (fromLot === null) {
    throw new LotNotFoundError(input.fromLotId);
  }
  const toLot = await deps.lotRepository.findById(input.organizationId, input.toLotId);
  if (toLot === null) {
    throw new LotNotFoundError(input.toLotId);
  }

  const weight = parseWeightG(input.weightG);
  const movements = await deps.stockMovementRepository.listByLot(
    input.organizationId,
    fromLot.id,
  );
  let physical = parseWeightG(fromLot.weightG);
  for (const movement of movements) {
    const delta = parseWeightG(movement.weightG);
    physical += movement.direction === 'in' ? delta : -delta;
  }
  if (physical - weight < 0n) {
    throw new InsufficientStockError(
      fromLot.id,
      input.weightG,
      formatWeightG(physical > 0n ? physical : 0n),
    );
  }

  const now = deps.clock.now();
  const out = createStockMovement({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    lotId: fromLot.id,
    locationId: fromLot.locationId,
    direction: 'out',
    weightG: input.weightG,
    reason: 'transfer',
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    postedAt: now,
    postedBy: input.postedBy,
  });
  const inbound = createStockMovement({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    lotId: toLot.id,
    locationId: toLot.locationId,
    direction: 'in',
    weightG: input.weightG,
    reason: 'transfer',
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    postedAt: now,
    postedBy: input.postedBy,
  });

  const appendedOut = await deps.stockMovementRepository.append(out);
  const appendedIn = await deps.stockMovementRepository.append(inbound);
  return { from: appendedOut, to: appendedIn };
}
