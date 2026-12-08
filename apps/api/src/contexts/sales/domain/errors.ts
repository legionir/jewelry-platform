/**
 * Sales context — خطاهای دامنه‌ای.
 *
 * کانتکست فروشنده (seller-side) مستقل از procurement است و فقط از طریق
 * شناسه‌های ارجاعی (sourceSalesOrderId/sourcePurchaseOrderId) به اسناد خریدار
 * لینک می‌شود؛ بدون نوشتن مستقیم در جدول کانتکست دیگر.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه کانتکست فروش. */
export class SalesError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'SalesError';
  }
}

/** مقدار پولی/اعشاری نامعتبر. */
export class InvalidMoneyError extends SalesError {
  constructor(field: string, value: string) {
    super('INVALID_MONEY', `مقدار «${field}» نامعتبر است: ${value}`, 422);
  }
}

/** سند یافت نشد (shipment/return). */
export class DocumentNotFoundError extends SalesError {
  constructor(type: string, id: string) {
    super(`${type.toUpperCase()}_NOT_FOUND`, `سند «${type}» یافت نشد: ${id}`, 404);
  }
}

/** کد سند در همان سازمان تکراری است. */
export class DuplicateDocumentCodeError extends SalesError {
  constructor(_type: string, code: string) {
    super('DUPLICATE_DOCUMENT_CODE', `کد سند «${code}» در این سازمان قبلاً ثبت شده است.`, 409);
  }
}

/** انتقال وضعیت مجاز نیست. */
export class InvalidStatusTransitionError extends SalesError {
  constructor(type: string, from: string, to: string) {
    super(
      'INVALID_STATUS_TRANSITION',
      `انتقال وضعیت «${type}» از «${from}» به «${to}» مجاز نیست.`,
      409,
    );
  }
}

/** دلیل برای عملیات حساس الزامی است. */
export class ReasonRequiredError extends SalesError {
  constructor(action: string) {
    super('REASON_REQUIRED', `«${action}» نیازمند دلیل ثبت‌شده است.`, 422);
  }
}

/** سند در وضعیتی نیست که عملیات روی آن انجام شود. */
export class InvalidDocumentStateError extends SalesError {
  constructor(message: string) {
    super('INVALID_DOCUMENT_STATE', message, 409);
  }
}

/** فهرست خطوط سند خالی است. */
export class EmptyLinesError extends SalesError {
  constructor(type: string) {
    super('EMPTY_LINES', `سند «${type}» باید حداقل یک خط داشته باشد.`, 422);
  }
}
