/**
 * Inventory context — حرکت موجودی (StockMovement).
 *
 * حرکات موجودی append-only هستند: هیچ movement پس از ثبت ویرایش یا حذف نمی‌شود؛
 * اصلاح فقط با ثبت یک movement معکوس (reversal) انجام می‌شود.
 *
 * direction:
 *   in  → افزایش موجودی لات
 *   out → کاهش موجودی لات
 *
 * reason:
 *   transfer | issue | return | adjustment | reversal
 */

import { AlreadyReversedError, CannotReverseReversalError, InventoryError } from './errors.js';
import { parseWeightG } from './weight.js';

/** جهت حرکت. */
export type StockMovementDirection = 'in' | 'out';

/** دلیل ثبت حرکت. */
export type StockMovementReason =
  | 'transfer'
  | 'issue'
  | 'return'
  | 'adjustment'
  | 'reversal';

/** نوع مرجع حرکت. */
export type StockMovementReferenceType =
  | 'sales_order'
  | 'purchase_order'
  | 'production_order'
  | 'work_order'
  | 'transfer'
  | 'reservation'
  | 'manual';

/** موجودیت حرکت موجودی (append-only). */
export interface StockMovement {
  readonly id: string;
  readonly organizationId: string;
  readonly lotId: string;
  /** موقعیت مبدأ/مقصد حرکت (برای transfer موقعیت مقصد). */
  readonly locationId: string;
  readonly direction: StockMovementDirection;
  /** وزن حرکت به‌صورت string (NUMERIC(20,6) گرم، همیشه مثبت). */
  readonly weightG: string;
  readonly reason: StockMovementReason;
  readonly referenceType: StockMovementReferenceType;
  readonly referenceId: string;
  /** شناسه حرکتی که این movement آن را معکوس کرده (null برای حرکات عادی). */
  readonly reversalOfId: string | null;
  readonly postedAt: Date;
  readonly postedBy: string;
  readonly createdAt: Date;
}

/** ورودی ساخت حرکت موجودی. */
export interface CreateStockMovementInput {
  readonly id: string;
  readonly organizationId: string;
  readonly lotId: string;
  readonly locationId: string;
  readonly direction: StockMovementDirection;
  readonly weightG: string;
  readonly reason: StockMovementReason;
  readonly referenceType: StockMovementReferenceType;
  readonly referenceId: string;
  readonly postedAt: Date;
  readonly postedBy: string;
}

/** ساخت حرکت موجودی با اعتبارسنجی (وزن مثبت، append-only). */
export function createStockMovement(input: CreateStockMovementInput): StockMovement {
  if (parseWeightG(input.weightG) <= 0n) {
    throw new InventoryError(
      'INVALID_MOVEMENT_WEIGHT',
      `وزن حرکت باید مثبت باشد: ${input.weightG}`,
    );
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    lotId: input.lotId,
    locationId: input.locationId,
    direction: input.direction,
    weightG: input.weightG,
    reason: input.reason,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    reversalOfId: null,
    postedAt: input.postedAt,
    postedBy: input.postedBy,
    createdAt: input.postedAt,
  };
}

/** ورودی ساخت حرکت معکوس. */
export interface CreateReversalInput {
  readonly id: string;
  readonly organizationId: string;
  readonly original: StockMovement;
  readonly postedAt: Date;
  readonly postedBy: string;
}

/**
 * ساخت حرکت معکوس یک movement موجود.
 *
 * قوانین:
 * - movement معکوسِ خودش قابل معکوس شدن نیست → CannotReverseReversalError.
 * - یک movement فقط یک‌بار معکوس می‌شود؛ اگر reversals آن موجود باشد
 *   → AlreadyReversedError (idempotent).
 */
export function createReversal(
  input: CreateReversalInput,
  existingReversals: readonly StockMovement[] = [],
): StockMovement {
  const original = input.original;
  if (original.reversalOfId !== null) {
    throw new CannotReverseReversalError(original.id);
  }
  const alreadyReversed = existingReversals.some(
    (movement) => movement.reversalOfId === original.id,
  );
  if (alreadyReversed) {
    throw new AlreadyReversedError(original.id);
  }
  return {
    id: input.id,
    organizationId: original.organizationId,
    lotId: original.lotId,
    locationId: original.locationId,
    direction: original.direction === 'in' ? 'out' : 'in',
    weightG: original.weightG,
    reason: 'reversal',
    referenceType: original.referenceType,
    referenceId: original.referenceId,
    reversalOfId: original.id,
    postedAt: input.postedAt,
    postedBy: input.postedBy,
    createdAt: input.postedAt,
  };
}