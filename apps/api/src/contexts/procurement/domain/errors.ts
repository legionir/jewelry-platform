/**
 * Procurement context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context procurement. */
export class ProcurementError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ProcurementError';
  }
}

/** خطای مقدار پولی/اعشاری نامعتبر. */
export class InvalidMoneyError extends ProcurementError {
  constructor(field: string, value: string) {
    super('INVALID_MONEY', `مقدار «${field}» نامعتبر است: ${value}`, 422);
  }
}

/** سند یافت نشد (RFQ/quotation/purchase order/change request). */
export class DocumentNotFoundError extends ProcurementError {
  constructor(type: string, id: string) {
    super(`${type.toUpperCase()}_NOT_FOUND`, `سند «${type}» یافت نشد: ${id}`, 404);
  }
}

/** کد سند در همان سازمان تکراری است. */
export class DuplicateDocumentCodeError extends ProcurementError {
  constructor(_type: string, code: string) {
    super('DUPLICATE_DOCUMENT_CODE', `کد سند «${code}» در این سازمان قبلاً ثبت شده است.`, 409);
  }
}

/** انتقال وضعیت مجاز نیست. */
export class InvalidStatusTransitionError extends ProcurementError {
  constructor(type: string, from: string, to: string) {
    super(
      'INVALID_STATUS_TRANSITION',
      `انتقال وضعیت «${type}» از «${from}» به «${to}» مجاز نیست.`,
      409,
    );
  }
}

/** دلیل برای انصراف/رد/تغییر الزامی است. */
export class ReasonRequiredError extends ProcurementError {
  constructor(action: string) {
    super('REASON_REQUIRED', `«${action}» نیازمند دلیل ثبت‌شده است.`, 422);
  }
}

/** سند در وضعیتی نیست که عملیات ا آن انجام شود. */
export class InvalidDocumentStateError extends ProcurementError {
  constructor(message: string) {
    super('INVALID_DOCUMENT_STATE', message, 409);
  }
}

/** فهرست خطوط سند خالی است. */
export class EmptyLinesError extends ProcurementError {
  constructor(type: string) {
    super('EMPTY_LINES', `سند «${type}» باید حداقل یک خط داشته باشد.`, 422);
  }
}
