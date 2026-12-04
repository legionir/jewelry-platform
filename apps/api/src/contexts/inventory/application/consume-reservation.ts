/**
 * Inventory — use case «مصرف رزرو».
 *
 * مصرف رزرو یعنی رزرو از دسترس خارج شد و وزن آن از موجودی فیزیکی کم شده است؛
 * بنابراین یک حرکت «out» با دلیل issue ثبت می‌شود (append-only).
 */

import { consumeReservation, type Reservation } from '../domain/reservation.js';
import { createStockMovement, type StockMovement } from '../domain/stock-movement.js';
import { LotNotFoundError, ReservationNotFoundError } from '../domain/errors.js';
import type {
  Clock,
  IdGenerator,
  LotRepository,
  ReservationRepository,
  StockMovementRepository,
} from './ports.js';

/** وابستگی‌های use case مصرف رزرو. */
export interface ConsumeReservationDeps {
  reservationRepository: ReservationRepository;
  lotRepository: LotRepository;
  stockMovementRepository: StockMovementRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case مصرف رزرو. */
export interface ConsumeReservationInput {
  organizationId: string;
  reservationId: string;
  postedBy: string;
}

/** نتیجه مصرف رزرو: رزرو مصرف‌شده و حرکت ثبت‌شده. */
export interface ConsumeReservationResult {
  reservation: Reservation;
  movement: StockMovement;
}

/** مصرف رزرو و ثبت حرکت خروج متناظر. */
export async function consumeReservationUseCase(
  deps: ConsumeReservationDeps,
  input: ConsumeReservationInput,
): Promise<ConsumeReservationResult> {
  const reservation = await deps.reservationRepository.findById(
    input.organizationId,
    input.reservationId,
  );
  if (reservation === null) {
    throw new ReservationNotFoundError(input.reservationId);
  }

  const lot = await deps.lotRepository.findById(input.organizationId, reservation.lotId);
  if (lot === null) {
    throw new LotNotFoundError(reservation.lotId);
  }

  const consumed = consumeReservation(reservation);
  const now = deps.clock.now();
  const movement = createStockMovement({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    lotId: lot.id,
    locationId: lot.locationId,
    direction: 'out',
    weightG: consumed.weightG,
    reason: 'issue',
    referenceType: 'reservation',
    referenceId: consumed.id,
    postedAt: now,
    postedBy: input.postedBy,
  });

  const saved = await deps.reservationRepository.save(consumed);
  const appended = await deps.stockMovementRepository.append(movement);
  return { reservation: saved, movement: appended };
}
