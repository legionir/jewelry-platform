/**
 * Inventory context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context inventory. */
export class InventoryError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'InventoryError';
  }
}

/** انبار یافت نشد. */
export class WarehouseNotFoundError extends InventoryError {
  constructor(id: string) {
    super('WAREHOUSE_NOT_FOUND', `انبار یافت نشد: ${id}`, 404);
  }
}

/** موقعیت (location) یافت نشد. */
export class LocationNotFoundError extends InventoryError {
  constructor(id: string) {
    super('LOCATION_NOT_FOUND', `موقعیت یافت نشد: ${id}`, 404);
  }
}

/** لات (lot) یافت نشد. */
export class LotNotFoundError extends InventoryError {
  constructor(id: string) {
    super('LOT_NOT_FOUND', `لات یافت نشد: ${id}`, 404);
  }
}

/** رزرو یافت نشد. */
export class ReservationNotFoundError extends InventoryError {
  constructor(id: string) {
    super('RESERVATION_NOT_FOUND', `رزرو یافت نشد: ${id}`, 404);
  }
}

/** موجودی کافی نیست (موجودی منفی block می‌شود). */
export class InsufficientStockError extends InventoryError {
  constructor(lotId: string, requestedG: string, availableG: string) {
    super(
      'INSUFFICIENT_STOCK',
      `موجودی کافی برای لات ${lotId} نیست (درخواست: ${requestedG} گرم، موجود: ${availableG} گرم)`,
      409,
    );
  }
}

/** حرکت قبلاً معکوس شده است (reversal idempotent است). */
export class AlreadyReversedError extends InventoryError {
  constructor(id: string) {
    super('ALREADY_REVERSED', `حرکت قبلاً معکوس شده است: ${id}`, 409);
  }
}

/** حرکت معکوس خودش قابل معکوس شدن نیست. */
export class CannotReverseReversalError extends InventoryError {
  constructor(id: string) {
    super('CANNOT_REVERSE_REVERSAL', `حرکت معکوس قابل معکوس شدن نیست: ${id}`, 409);
  }
}