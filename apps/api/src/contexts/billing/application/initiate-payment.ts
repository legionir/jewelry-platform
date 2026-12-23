/**
 * Billing context — use case «شروع پرداخت» (createPaymentIntent در درگاه).
 *
 * مبلغ فقط integer ریال است؛ هرگز float.
 */

import { InvoiceNotFoundError } from '../domain/errors.js';
import { createPayment } from '../domain/payment.js';
import type {
  InvoiceRepository,
  PaymentRepository,
  PaymentGateway,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case شروع پرداخت. */
export interface InitiatePaymentDeps {
  invoiceRepository: InvoiceRepository;
  paymentRepository: PaymentRepository;
  paymentGateway: PaymentGateway;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface InitiatePaymentInput {
  invoiceId: string;
}

/** خروجی use case. */
export interface InitiatePaymentOutput {
  gatewayRef: string;
  paymentId: string;
  redirectUrl?: string;
  /** true وقتی درخواست تکراری همان پرداخت در انتظار را برگرداند (بدون intent جدید در درگاه). */
  idempotent: boolean;
}

/** اجرای use case شروع پرداخت. */
export async function initiatePaymentUseCase(
  deps: InitiatePaymentDeps,
  input: InitiatePaymentInput,
): Promise<InitiatePaymentOutput> {
  const invoice = await deps.invoiceRepository.findById(input.invoiceId);
  if (invoice === null) {
    throw new InvoiceNotFoundError(input.invoiceId);
  }
  // فاکتور معوق (overdue) هم قابل پرداخت است؛ فقط draft/paid/void پذیرفته نمی‌شوند.
  if (invoice.status !== 'issued' && invoice.status !== 'overdue') {
    throw new Error(
      `فاکتور در وضعیت قابل پرداخت نیست: ${invoice.status}`,
    );
  }

  // Idempotency: اگر برای این فاکتور پرداخت در وضعیت «آغازشده» وجود دارد،
  // همان را برمی‌گردانیم تا کلیک/درخواست دوباره intent تکراری در درگاه نسازد.
  const existing = await deps.paymentRepository.findByInvoice(invoice.id);
  const pending = existing.find((item) => item.status === 'initiated');
  if (pending !== undefined) {
    return {
      gatewayRef: pending.gatewayRef,
      paymentId: pending.id,
      idempotent: true,
    };
  }

  // Create payment intent in gateway
  const intent = await deps.paymentGateway.createPaymentIntent({
    id: invoice.id,
    number: invoice.number,
    amountRial: invoice.amountRial,
  });

  // Create payment record (initiated)
  const now = deps.clock.now();
  const payment = createPayment({
    id: deps.idGenerator.generate(),
    invoiceId: invoice.id,
    amountRial: invoice.amountRial,
    gatewayRef: intent.gatewayRef,
    createdAt: now,
  });

  await deps.paymentRepository.create(payment);

  return {
    gatewayRef: intent.gatewayRef,
    paymentId: payment.id,
    idempotent: false,
    ...(intent.redirectUrl !== undefined ? { redirectUrl: intent.redirectUrl } : {}),
  };
}
