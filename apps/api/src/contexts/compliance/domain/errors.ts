/**
 * Compliance context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context compliance. */
export class ComplianceError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ComplianceError';
  }
}

/** هدر tenant الزامی است. */
export class TenantRequiredError extends ComplianceError {
  constructor() {
    super('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
    this.name = 'TenantRequiredError';
  }
}

// ---- rulebook -------------------------------------------------------------

/** نسخه rulebook یافت نشد. */
export class RulebookVersionNotFoundError extends ComplianceError {
  constructor(id: string) {
    super('RULEBOOK_VERSION_NOT_FOUND', `نسخه rulebook یافت نشد: ${id}`, 404);
    this.name = 'RulebookVersionNotFoundError';
  }
}

/** نسخه قبلاً فعال شده و immutable است. */
export class RulebookVersionImmutableError extends ComplianceError {
  constructor(id: string) {
    super('RULEBOOK_VERSION_IMMUTABLE', `نسخه «${id}» قبلاً فعال شده و تغییر نمی‌کند.`, 409);
    this.name = 'RulebookVersionImmutableError';
  }
}

/** تاریخ اثر فعال‌سازی نامعتبر است. */
export class InvalidEffectiveDateError extends ComplianceError {
  constructor(value: string) {
    super('INVALID_EFFECTIVE_DATE', `تاریخ اثر نامعتبر است: ${value}`, 422);
    this.name = 'InvalidEffectiveDateError';
  }
}

// ---- invoice --------------------------------------------------------------

/** صورتحساب یافت نشد. */
export class InvoiceNotFoundError extends ComplianceError {
  constructor(id: string) {
    super('INVOICE_NOT_FOUND', `صورتحساب یافت نشد: ${id}`, 404);
    this.name = 'InvoiceNotFoundError';
  }
}

/** صورتحساب قبلاً منتشر شده است. */
export class InvoiceAlreadyIssuedError extends ComplianceError {
  constructor(id: string) {
    super('INVOICE_ALREADY_ISSUED', `صورتحساب «${id}» قبلاً منتشر شده است.`, 409);
    this.name = 'InvoiceAlreadyIssuedError';
  }
}

/** شماره صورتحساب تکراری است (idempotency). */
export class DuplicateInvoiceNumberError extends ComplianceError {
  constructor(number: string) {
    super('DUPLICATE_INVOICE_NUMBER', `شماره صورتحساب «${number}» قبلاً استفاده شده است.`, 409);
    this.name = 'DuplicateInvoiceNumberError';
  }
}

/** مبلغ/وزن decimal نامعتبر. */
export class InvalidAmountError extends ComplianceError {
  constructor(field: string, value: string) {
    super('INVALID_AMOUNT', `مقدار «${field}» نامعتبر است: ${value}`, 422);
    this.name = 'InvalidAmountError';
  }
}

/** اقلام صورتحساب خالی است. */
export class EmptyInvoiceItemsError extends ComplianceError {
  constructor() {
    super('EMPTY_INVOICE_ITEMS', 'صورتحساب باید حداقل یک قلم داشته باشد.', 422);
    this.name = 'EmptyInvoiceItemsError';
  }
}

/** جمع اجزا با مبلغ کل صورتحساب نمی‌خواند. */
export class InvoiceTotalMismatchError extends ComplianceError {
  constructor(expected: string, actual: string) {
    super(
      'INVOICE_TOTAL_MISMATCH',
      `جمع اجزا (${actual}) با مبلغ کل (${expected}) نمی‌خواند.`,
      422,
    );
    this.name = 'InvoiceTotalMismatchError';
  }
}

// ---- adapters -------------------------------------------------------------

/** پیکربندی adapter نامعتبر است (fail-fast در factory). */
export class AdapterConfigurationError extends ComplianceError {
  constructor(adapter: string, reason: string) {
    super('ADAPTER_CONFIG_INVALID', 'پیکربندی ' + adapter + ' نامعتبر است: ' + reason, 500);
    this.name = 'AdapterConfigurationError';
  }
}

/** فراخوانی adapter خارجی شکست خورد. */
export class AdapterInvocationError extends ComplianceError {
  constructor(adapter: string, reason: string) {
    super('ADAPTER_INVOCATION_FAILED', `فراخوانی ${adapter} شکست خورد: ${reason}`, 502);
    this.name = 'AdapterInvocationError';
  }
}

/** گیرنده پیام SMS نامعتبر است. */
export class InvalidSmsRecipientError extends ComplianceError {
  constructor(value: string) {
    super('INVALID_SMS_RECIPIENT', `شماره موبایل نامعتبر است: ${value}`, 422);
    this.name = 'InvalidSmsRecipientError';
  }
}

/** مبلغ پرداخت خارج از محدوده مجاز است. */
export class PaymentAmountOutOfBoundsError extends ComplianceError {
  constructor(amount: string) {
    super('PAYMENT_AMOUNT_OUT_OF_BOUNDS', `مبلغ پرداخت خارج از محدوده است: ${amount}`, 422);
    this.name = 'PaymentAmountOutOfBoundsError';
  }
}

/** نرخ ارز/طلا نامعتبر است. */
export class InvalidRateValueError extends ComplianceError {
  constructor(rate: string) {
    super('INVALID_RATE_VALUE', `نرخ نامعتبر است: ${rate}`, 422);
    this.name = 'InvalidRateValueError';
  }
}
