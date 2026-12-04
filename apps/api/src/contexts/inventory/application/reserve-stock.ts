/**
 * Inventory — use case «رزرو موجودی یک لات».
 *
 * رزرو موجودی را از دسترس خارج می‌کند اما حرکت فیزیکی ثبت نمی‌کند:
 * موجودی قابل‌استفاده = موجودی فیزیکی - مجموع رزروهای active.
 * اگر وزن درخواستی از موجودی قابل‌استفاده بیشتر باشد، InsufficientStockError.
 */

import {
  createReservation,
  type Reservation,
  type ReservationReferenceType,
} from '../domain/reservation.js';
import { InsufficientStockError, LotNotFoundError } from '../domain/errors.js';
import { formatWeightG, parseWeightG } from '../domain/weight.js';
import type {
  Clock,
  IdGenerator,
  LotRepository,
  ReservationRepository,
  StockMovementRepository,
} from './ports.js';

/** وابستگی‌های use case رزرو. */
export interface ReserveStockDeps {
  lotRepository: LotRepository;
  reservationRepository: ReservationRepository;
  stockMovementRepository: StockMovementRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case رزرو. */
export interface ReserveStockInput {
  organizationId: string;
  lotId: string;
  weightG: string;
  referenceType: ReservationReferenceType;
  referenceId: string;
}

/** رزرو موجودی یک لات در tenant جاری. */
export async function reserveStock(
  deps: ReserveStockDeps,
  input: ReserveStockInput,
): Promise<Reservation> {
  const lot = await deps.lotRepository.findById(input.organizationId, input.lotId);
  if (lot === null) {
    throw new LotNotFoundError(input.lotId);
  }

  const movements = await deps.stockMovementRepository.listByLot(input.organizationId, lot.id);
  let physical = parseWeightG(lot.weightG);
  for (const movement of movements) {
    const weight = parseWeightG(movement.weightG);
    physical += movement.direction === 'in' ? weight : -weight;
  }

  const active = await deps.reservationRepository.listActiveByLot(input.organizationId, lot.id);
  let reserved = 0n;
  for (const reservation of active) {
    reserved += parseWeightG(reservation.weightG);
  }

  const available = physical - reserved;
  const requested = parseWeightG(input.weightG);
  if (requested > available) {
    throw new InsufficientStockError(
      lot.id,
      input.weightG,
      formatWeightG(available > 0n ? available : 0n),
    );
  }

  const reservation = createReservation({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    lotId: lot.id,
    weightG: input.weightG,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    createdAt: deps.clock.now(),
  });
  return deps.reservationRepository.create(reservation);
}
