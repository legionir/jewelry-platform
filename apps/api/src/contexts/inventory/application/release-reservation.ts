/**
 * Inventory — use case «آزادسازی رزرو».
 *
 * رزرو آزادشده دیگر از موجودی قابل‌استفاده کم نمی‌شود؛ هیچ حرکت فیزیکی
 * ثبت نمی‌شود (حرکات append-only هستند).
 */

import { releaseReservation, type Reservation } from '../domain/reservation.js';
import { ReservationNotFoundError } from '../domain/errors.js';
import type { ReservationRepository } from './ports.js';

/** وابستگی‌های use case آزادسازی رزرو. */
export interface ReleaseReservationDeps {
  reservationRepository: ReservationRepository;
}

/** ورودی use case آزادسازی رزرو. */
export interface ReleaseReservationInput {
  organizationId: string;
  reservationId: string;
}

/** آزادسازی رزرو در tenant جاری. */
export async function releaseReservationUseCase(
  deps: ReleaseReservationDeps,
  input: ReleaseReservationInput,
): Promise<Reservation> {
  const reservation = await deps.reservationRepository.findById(
    input.organizationId,
    input.reservationId,
  );
  if (reservation === null) {
    throw new ReservationNotFoundError(input.reservationId);
  }
  const released = releaseReservation(reservation);
  return deps.reservationRepository.save(released);
}
