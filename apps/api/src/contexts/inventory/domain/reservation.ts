/**
 * Inventory context — رزرو (Reservation).
 *
 * رزرو موجودی را از دسترس خارج می‌کند اما حرکت فیزیکی ثبت نمی‌کند.
 * موجودی قابل‌استفاده = موجودی فیزیکی - مجموع رزروهای active.
 */

import { InventoryError } from './errors.js';
import { parseWeightG } from './weight.js';

/** وضعیت رزرو. */
export type ReservationStatus = 'active' | 'released' | 'consumed';

/** نوع مرجع رزرو (چه چیزی رزرو را درخواست کرده). */
export type ReservationReferenceType =
  | 'sales_order'
  | 'production_order'
  | 'transfer'
  | 'manual';

/** موجودیت رزرو. */
export interface Reservation {
  readonly id: string;
  readonly organizationId: string;
  readonly lotId: string;
  readonly weightG: string;
  readonly referenceType: ReservationReferenceType;
  readonly referenceId: string;
  readonly status: ReservationStatus;
  readonly createdAt: Date;
}

/** ورودی ساخت رزرو. */
export interface CreateReservationInput {
  readonly id: string;
  readonly organizationId: string;
  readonly lotId: string;
  readonly weightG: string;
  readonly referenceType: ReservationReferenceType;
  readonly referenceId: string;
  readonly createdAt: Date;
}

/** ساخت رزرو با اعتبارسنجی. */
export function createReservation(input: CreateReservationInput): Reservation {
  if (parseWeightG(input.weightG) <= 0n) {
    throw new InventoryError(
      'INVALID_RESERVATION_WEIGHT',
      `وزن رزرو باید مثبت باشد: ${input.weightG}`,
    );
  }
  if (input.referenceId.trim().length === 0) {
    throw new InventoryError(
      'INVALID_RESERVATION_REFERENCE',
      'شناسه مرجع رزرو نمی‌تواند خالی باشد.',
    );
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    lotId: input.lotId,
    weightG: input.weightG,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    status: 'active',
    createdAt: input.createdAt,
  };
}

/** آزادسازی رزرو (release). */
export function releaseReservation(reservation: Reservation): Reservation {
  if (reservation.status !== 'active') {
    throw new InventoryError(
      'RESERVATION_NOT_ACTIVE',
      `رزرو قابل آزادسازی نیست (وضعیت: ${reservation.status}): ${reservation.id}`,
      409,
    );
  }
  return { ...reservation, status: 'released' };
}

/** مصرف رزرو (consume). */
export function consumeReservation(reservation: Reservation): Reservation {
  if (reservation.status !== 'active') {
    throw new InventoryError(
      'RESERVATION_NOT_ACTIVE',
      `رزرو قابل مصرف نیست (وضعیت: ${reservation.status}): ${reservation.id}`,
      409,
    );
  }
  return { ...reservation, status: 'consumed' };
}
