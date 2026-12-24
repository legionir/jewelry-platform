/**
 * Billing context — use case «پردازش callback درگاه» (idempotent).
 *
 * - callback تکراری با همان gatewayRef: دوباره پرداخت ثبت/اعمال نمی‌شود.
 * - پرداخت موفق: invoice → paid، subscription → active (PAYMENT_SUCCEEDED).
 * - پرداخت ناموفق: invoice paid نمی‌شود، subscription → past_due (PAYMENT_FAILED).
 */

import {
  InvoiceNotFoundError,
  PaymentNotFoundError,
  PaymentVerificationMismatchError,
} from '../domain/errors.js';
import { markPaid } from '../domain/invoice.js';
import { markFailed, markSucceeded } from '../domain/payment.js';
import { transition } from '../domain/subscription.js';
import type {
  InvoiceRepository,
  PaymentRepository,
  SubscriptionRepository,
  PaymentGateway,
  Clock,
} from './ports.js';

/** وابستگی‌های use case callback پرداخت. */
export interface HandlePaymentCallbackDeps {
  invoiceRepository: InvoiceRepository;
  paymentRepository: PaymentRepository;
  subscriptionRepository: SubscriptionRepository;
  paymentGateway: PaymentGateway;
  clock: Clock;
}

/** ورودی use case. */
export interface HandlePaymentCallbackInput {
  gatewayRef: string;
}

/** خروجی use case. */
export interface HandlePaymentCallbackOutput {
  succeeded: boolean;
  idempotent: boolean;
  paymentId: string;
}

/** اجرای use case callback پرداخت. */
export async function handlePaymentCallbackUseCase(
  deps: HandlePaymentCallbackDeps,
  input: HandlePaymentCallbackInput,
): Promise<HandlePaymentCallbackOutput> {
  // Idempotency: اگر پرداخت قبلاً برای این gatewayRef پردازش شده است،
  // دوباره اعمال نمی‌شود.
  const existingPayment = await deps.paymentRepository.findByGatewayRef(
    input.gatewayRef,
  );

  if (
    existingPayment !== null &&
    (existingPayment.status === 'succeeded' ||
      existingPayment.status === 'failed')
  ) {
    return {
      succeeded: existingPayment.status === 'succeeded',
      idempotent: true,
      paymentId: existingPayment.id,
    };
  }

  // Verify با درگاه
  const verification = await deps.paymentGateway.verifyPayment(
    input.gatewayRef,
  );
  const now = deps.clock.now();

  // Payment باید از مرحله initiate وجود داشته باشد
  let payment = existingPayment;
  if (payment === null) {
    throw new PaymentNotFoundError(input.gatewayRef);
  }

  // Invoice مربوطه
  const invoice = await deps.invoiceRepository.findById(payment.invoiceId);
  if (invoice === null) {
    throw new InvoiceNotFoundError(payment.invoiceId);
  }

  if (verification.succeeded) {
    // پاسخ «موفق» فقط وقتی معتبر است که مبلغ ریالی و شناسهٔ تراکنش واقعی وجود
    // داشته باشند و مبلغ هم‌زمان با رکورد پرداخت و فاکتور صادرشده یکسان باشد.
    // در هر ناسازگاری fail closed می‌مانیم و هیچ entitlementی فعال نمی‌شود.
    if (
      !Number.isSafeInteger(verification.amountRial)
      || verification.amountRial !== payment.amountRial
      || verification.amountRial !== invoice.amountRial
      || verification.paymentId.trim().length === 0
    ) {
      throw new PaymentVerificationMismatchError();
    }

    // پرداخت موفق: payment → succeeded، invoice → paid، subscription → active
    payment = markSucceeded({ id: payment.id }, payment);
    await deps.paymentRepository.update(payment);

    const updatedInvoice = markPaid(
      { id: invoice.id, paymentId: payment.id, paidAt: now },
      invoice,
    );
    await deps.invoiceRepository.update(updatedInvoice);

    const subscription = await deps.subscriptionRepository.findById(
      invoice.subscriptionId,
    );
    if (subscription !== null) {
      const updatedSub = transition(subscription, 'PAYMENT_SUCCEEDED', {
        now,
        billingCycle: undefined,
      });
      await deps.subscriptionRepository.update(updatedSub);
    }

    return {
      succeeded: true,
      idempotent: false,
      paymentId: payment.id,
    };
  }

  // پرداخت ناموفق: payment → failed، subscription → past_due
  payment = markFailed({ id: payment.id }, payment);
  await deps.paymentRepository.update(payment);

  const subscription = await deps.subscriptionRepository.findById(
    invoice.subscriptionId,
  );
  if (subscription !== null) {
    const updatedSub = transition(subscription, 'PAYMENT_FAILED', {
      now,
      billingCycle: undefined,
    });
    await deps.subscriptionRepository.update(updatedSub);
  }

  return {
    succeeded: false,
    idempotent: false,
    paymentId: payment.id,
  };
}
