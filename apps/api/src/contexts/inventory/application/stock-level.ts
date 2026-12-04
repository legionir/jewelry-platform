/**
 * Inventory — use case «سطح موجودی یک لات».
 *
 * موجودی فیزیکی = وزن اولیه لات + مجموع (in) منهای مجموع (out) حرکات.
 * موجودی قابل‌استفاده = موجودی فیزیکی - مجموع رزروهای active.
 * همه محاسبات با BigInt میکروگرم انجام می‌شود (هیچ float).
 */

import { LotNotFoundError } from '../domain/errors.js';
import { formatWeightG, parseWeightG } from '../domain/weight.js';
import type {
  LotRepository,
  ReservationRepository,
  StockMovementRepository,
} from './ports.js';

/** وابستگی‌های use case سطح موجودی. */
export interface StockLevelDeps {
  lotRepository: LotRepository;
  stockMovementRepository: StockMovementRepository;
  reservationRepository: ReservationRepository;
}

/** ورودی use case سطح موجودی. */
export interface StockLevelInput {
  organizationId: string;
  lotId: string;
}

/** سطح موجودی یک لات. */
export interface StockLevel {
  lotId: string;
  physicalWeightG: string;
  reservedWeightG: string;
  availableWeightG: string;
}

/** محاسبه سطح موجودی یک لات در tenant جاری. */
export async function getStockLevel(
  deps: StockLevelDeps,
  input: StockLevelInput,
): Promise<StockLevel> {
  const lot = await deps.lotRepository.findById(input.organizationId, input.lotId);
  if (lot === null) {
    throw new LotNotFoundError(input.lotId);
  }

  const movements = await deps.stockMovementRepository.listByLot(input.organizationId, lot.id);
  let physical = parseWeightG(lot.weightG);
  for (const movement of movements) {
    const delta = parseWeightG(movement.weightG);
    physical += movement.direction === 'in' ? delta : -delta;
  }

  const active = await deps.reservationRepository.listActiveByLot(input.organizationId, lot.id);
  let reserved = 0n;
  for (const reservation of active) {
    reserved += parseWeightG(reservation.weightG);
  }

  const available = physical - reserved;
  return {
    lotId: lot.id,
    physicalWeightG: formatWeightG(physical),
    reservedWeightG: formatWeightG(reserved),
    availableWeightG: formatWeightG(available > 0n ? available : 0n),
  };
}
