/**
 * Billing context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context billing. */
export class BillingError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'BillingError';
  }
}

/** transition مجاز نیست. */
export class InvalidTransitionError extends BillingError {
  constructor(from: string, to: string | null, event: string) {
    super(
      'INVALID_TRANSITION',
      `تغییر وضعیت از ${from} به ${to ?? 'null'} با رویداد ${event} مجاز نیست.`,
      409,
    );
  }
}

/** پلن یافت نشد. */
export class PlanNotFoundError extends BillingError {
  constructor(id: string) {
    super('PLAN_NOT_FOUND', `پلن یافت نشد: ${id}`, 404);
  }
}

/** تغییر پلن برای این اشتراک مجاز نیست (وضعیت نامناسب یا پلن یکسان). */
export class PlanChangeNotAllowedError extends BillingError {
  constructor(message: string) {
    super('PLAN_CHANGE_NOT_ALLOWED', message, 409);
  }
}

/** پلن غیرفعال است. */
export class PlanInactiveError extends BillingError {
  constructor(code: string) {
    super('PLAN_INACTIVE', `پلن غیرفعال است: ${code}`, 400);
  }
}

/** اشتراک یافت نشد. */
export class SubscriptionNotFoundError extends BillingError {
  constructor(id: string) {
    super('SUBSCRIPTION_NOT_FOUND', `اشتراک یافت نشد: ${id}`, 404);
  }
}

/** پیکربندی پلن نامعتبر. */
export class InvalidPlanConfigError extends BillingError {
  constructor(message: string) {
    super('INVALID_PLAN_CONFIG', message, 400);
  }
}

/** فاکتور یافت نشد. */
export class InvoiceNotFoundError extends BillingError {
  constructor(id: string) {
    super('INVOICE_NOT_FOUND', `فاکتور یافت نشد: ${id}`, 404);
  }
}

/** پرداخت یافت نشد. */
export class PaymentNotFoundError extends BillingError {
  constructor(id: string) {
    super('PAYMENT_NOT_FOUND', `پرداخت یافت نشد: ${id}`, 404);
  }
}

/** نتیجهٔ تأیید درگاه با مبلغ مورد انتظار/تراکنش ذخیره‌شده تطبیق ندارد. */
export class PaymentVerificationMismatchError extends BillingError {
  constructor() {
    super('PAYMENT_VERIFICATION_MISMATCH', 'نتیجهٔ تأیید درگاه با پرداخت مورد انتظار تطبیق ندارد.', 409);
  }
}

/** فاکتور قبلاً پرداخت شده است (idempotent). */
export class InvoiceAlreadyPaidError extends BillingError {
  constructor(id: string) {
    super('INVOICE_ALREADY_PAID', `فاکتور ${id} قبلاً پرداخت شده است.`, 409);
  }
}

/** مبلغ فاکتور نامعتبر. */
export class InvalidInvoiceAmountError extends BillingError {
  constructor(amount: unknown) {
    super('INVALID_INVOICE_AMOUNT', `مبلغ فاکتور نامعتبر است: ${String(amount)}`, 400);
  }
}

/** ویژگی مجاز نیست (403). */
export class FeatureNotEntitledError extends BillingError {
  constructor(feature: string) {
    super(
      'FEATURE_NOT_ENTITLED',
      `ویژگی «${feature}» در این پلن مجاز نیست.`,
      403,
    );
  }
}

/** حد مجاز عبور شد (403). */
export class LimitExceededError extends BillingError {
  constructor(limitKey: string, currentUsage: number, limit: number) {
    super(
      'LIMIT_EXCEEDED',
      `حد «${limitKey}» عبور شد: استفاده ${currentUsage} از حد ${limit}.`,
      403,
    );
  }
}

/** اشتراک سازمان فعال نیست (403). */
export class SubscriptionInactiveError extends BillingError {
  constructor(organizationId: string, status: string) {
    super(
      'SUBSCRIPTION_INACTIVE',
      `اشتراک سازمان ${organizationId} فعال نیست (وضعیت: ${status}).`,
      403,
    );
  }
}

/** درگاه پرداخت بیرونی در دسترس نیست یا پاسخ نامعتبر داد (502). */
export class PaymentGatewayUnavailableError extends BillingError {
  constructor(provider: string, reason: string) {
    super(
      'PAYMENT_GATEWAY_UNAVAILABLE',
      `درگاه پرداخت ${provider} در دسترس نیست یا پاسخ نامعتبر داد: ${reason}`,
      502,
    );
    this.name = 'PaymentGatewayUnavailableError';
  }
}
