/**
 * Keifi context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context keifi. */
export class KeifiError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'KeifiError';
  }
}

/** قالب معامله یافت نشد. */
export class TradeTemplateNotFoundError extends KeifiError {
  constructor(id: string) {
    super('TRADE_TEMPLATE_NOT_FOUND', `قالب معامله یافت نشد: ${id}`, 404);
    this.name = 'TradeTemplateNotFoundError';
  }
}

/** کد قالب در سازمان تکراری است. */
export class DuplicateTemplateCodeError extends KeifiError {
  constructor(code: string) {
    super('DUPLICATE_TEMPLATE_CODE', `کد قالب «${code}» در این سازمان قبلا ثبت شده است.`, 409);
    this.name = 'DuplicateTemplateCodeError';
  }
}

/** قالب معامله غیرفعال است. */
export class TemplateInactiveError extends KeifiError {
  constructor(code: string) {
    super('TEMPLATE_INACTIVE', `قالب معامله «${code}» غیرفعال است.`, 409);
    this.name = 'TemplateInactiveError';
  }
}

/** معامله یافت نشد. */
export class TradeNotFoundError extends KeifiError {
  constructor(id: string) {
    super('TRADE_NOT_FOUND', `معامله یافت نشد: ${id}`, 404);
    this.name = 'TradeNotFoundError';
  }
}

/** انتقال وضعیت معامله مجاز نیست. */
export class InvalidTradeTransitionError extends KeifiError {
  constructor(from: string, to: string) {
    super('INVALID_TRADE_TRANSITION', `انتقال وضعیت معامله از «${from}» به «${to}» مجاز نیست.`, 409);
    this.name = 'InvalidTradeTransitionError';
  }
}

/** فیلد الزامی قالب مقدار نداشته است. */
export class TemplateFieldRequiredError extends KeifiError {
  constructor(field: string) {
    super('TEMPLATE_FIELD_REQUIRED', `فیلد الزامی قالب مقدار ندارد: ${field}`, 422);
    this.name = 'TemplateFieldRequiredError';
  }
}

/** فیلد خارج از تعریف قالب است. */
export class UnknownTemplateFieldError extends KeifiError {
  constructor(field: string) {
    super('UNKNOWN_TEMPLATE_FIELD', `فیلد «${field}» در قالب تعریف نشده است.`, 422);
    this.name = 'UnknownTemplateFieldError';
  }
}

/** مقدار فیلد با نوع تعریف‌شده در قالب سازگار نیست. */
export class InvalidTemplateFieldValueError extends KeifiError {
  constructor(field: string, expectedType: string) {
    super(
      'INVALID_TEMPLATE_FIELD_VALUE',
      `مقدار فیلد «${field}» باید از نوع «${expectedType}» باشد.`,
      422,
    );
    this.name = 'InvalidTemplateFieldValueError';
  }
}

/** تحویل یافت نشد. */
export class DeliveryNotFoundError extends KeifiError {
  constructor(id: string) {
    super('DELIVERY_NOT_FOUND', `تحویل یافت نشد: ${id}`, 404);
    this.name = 'DeliveryNotFoundError';
  }
}

/** تحویل قبلا تأیید شده است. */
export class DeliveryAlreadyConfirmedError extends KeifiError {
  constructor(id: string) {
    super('DELIVERY_ALREADY_CONFIRMED', `تحویل «${id}» قبلا تأیید شده است.`, 409);
    this.name = 'DeliveryAlreadyConfirmedError';
  }
}

/** تأییدکننده باید طرف مقابل معامله باشد. */
export class DeliveryCounterpartyRequiredError extends KeifiError {
  constructor() {
    super('DELIVERY_COUNTERPARTY_REQUIRED', 'تأیید تحویل فقط توسط طرف مقابل مجاز است.', 403);
    this.name = 'DeliveryCounterpartyRequiredError';
  }
}

/** معامله در وضعیت فعلی قابل تأیید نیست. */
export class TradeNotConfirmableError extends KeifiError {
  constructor(status: string) {
    super('TRADE_NOT_CONFIRMABLE', `معامله در وضعیت «${status}» قابل تأیید نیست.`, 409);
    this.name = 'TradeNotConfirmableError';
  }
}

/** تأییدکننده باید طرف مقابل معامله باشد (توافق). */
export class TradeCounterpartyRequiredError extends KeifiError {
  constructor() {
    super('TRADE_COUNTERPARTY_REQUIRED', 'تأیید معامله فقط توسط طرف مقابل مجاز است.', 403);
    this.name = 'TradeCounterpartyRequiredError';
  }
}

/** وزن نامعتبر. */
export class InvalidWeightError extends KeifiError {
  constructor(weightG: string) {
    super('INVALID_WEIGHT', `وزن نامعتبر است: ${weightG}`, 422);
    this.name = 'InvalidWeightError';
  }
}

/** عیار نامعتبر (integer بین 1 و 1000). */
export class InvalidFinenessError extends KeifiError {
  constructor(fineness: number) {
    super('INVALID_FINENESS', `عیار نامعتبر است (باید بین 1 و 1000 باشد): ${fineness}`, 422);
    this.name = 'InvalidFinenessError';
  }
}

/** مقدار پولی/اعشاری نامعتبر. */
export class InvalidMoneyError extends KeifiError {
  constructor(field: string, value: string) {
    super('INVALID_MONEY', `مقدار «${field}» نامعتبر است: ${value}`, 422);
    this.name = 'InvalidMoneyError';
  }
}

/** نرخ snapshot نامعتبر است. */
export class InvalidRateError extends KeifiError {
  constructor(rate: string) {
    super('INVALID_RATE', `نرخ نامعتبر است: ${rate}`, 422);
    this.name = 'InvalidRateError';
  }
}

/** هدر tenant الزامی است. */
export class TenantRequiredError extends KeifiError {
  constructor() {
    super('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
    this.name = 'TenantRequiredError';
  }
}

/** جمع اقلام تراکنش با مبلغ کل اعلام‌شده هم‌خوانی ندارد. */
export class PosTotalMismatchError extends KeifiError {
  constructor(expected: string, declared: string) {
    super(
      'POS_TOTAL_MISMATCH',
      `مبلغ کل (${declared}) با جمع اقلام (${expected}) هم‌خوانی ندارد.`,
      422,
    );
    this.name = 'PosTotalMismatchError';
  }
}

/** تراکنش POS یافت نشد. */
export class PosTransactionNotFoundError extends KeifiError {
  constructor(id: string) {
    super('POS_TRANSACTION_NOT_FOUND', `تراکنش POS یافت نشد: ${id}`, 404);
    this.name = 'PosTransactionNotFoundError';
  }
}

/** سند مرجع برای تبدیل معتبر نیست (باید معامله تأییدشده باشد). */
export class InvalidReferenceDocumentError extends KeifiError {
  constructor(id: string) {
    super(
      'INVALID_REFERENCE_DOCUMENT',
      `سند مرجع «${id}» برای تبدیل معتبر نیست؛ تغییر موجودی فقط با delivery تأییدشده مجاز است.`,
      409,
    );
    this.name = 'InvalidReferenceDocumentError';
  }
}

/** سفارش تعمیر/سفارشی یافت نشد. */
export class RepairOrderNotFoundError extends KeifiError {
  constructor(id: string) {
    super('REPAIR_ORDER_NOT_FOUND', `سفارش یافت نشد: ${id}`, 404);
    this.name = 'RepairOrderNotFoundError';
  }
}

/** انتقال وضعیت سفارش تعمیر مجاز نیست. */
export class InvalidRepairTransitionError extends KeifiError {
  constructor(from: string, to: string) {
    super('INVALID_REPAIR_TRANSITION', `انتقال وضعیت سفارش از «${from}» به «${to}» مجاز نیست.`, 409);
    this.name = 'InvalidRepairTransitionError';
  }
}
