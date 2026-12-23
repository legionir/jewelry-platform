/**
 * Billing context — use case «تلاش مجدد خودکار پرداخت‌های ناموفق».
 *
 * برای هر پرداخت ناموفق (قدیمی‌ترین اول):
 * - اگر فاکتور دیگر قابل پرداخت نیست (paid/void/draft) → skip.
 * - اگر برای فاکتور پرداخت «آغازشده» وجود دارد → skip (جلوگیری از intent تکراری).
 * - اگر تعداد تلاش‌های ناموفق فاکتور به سقف `maxAttempts` رسیده → skip.
 * - در غیر این صورت intent جدید در درگاه ساخته و پرداخت initiated ثبت می‌شود.
 *
 * این use case عمداً بین‌سازمانی است و فقط از route با کلید ادمین پلتفرم صدا
 * زده می‌شود. خطای درگاه برای یک فاکتور مانع پردازش بقیه نمی‌شود.
 */

import { createPayment } from '../domain/payment.js';
import type {
  Clock,
  IdGenerator,
  InvoiceRepository,
  PaymentGateway,
  PaymentRepository,
} from './ports.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const DEFAULT_MAX_ATTEMPTS = 3;
const MAX_ATTEMPTS_CAP = 10;

export interface RetryFailedPaymentsDeps {
  paymentRepository: PaymentRepository;
  invoiceRepository: InvoiceRepository;
  paymentGateway: PaymentGateway;
  clock: Clock;
  idGenerator: IdGenerator;
}

export interface RetryFailedPaymentsInput {
  limit?: number;
  maxAttempts?: number;
}

export type RetrySkipReason =
  | 'invoice_not_payable'
  | 'already_pending'
  | 'attempts_exhausted'
  | 'gateway_error';

export interface RetryFailedPaymentsOutput {
  evaluated: number;
  retried: Array<{
    invoiceId: string;
    previousPaymentId: string;
    paymentId: string;
    gatewayRef: string;
    redirectUrl?: string;
  }>;
  skipped: Array<{
    invoiceId: string;
    paymentId: string;
    reason: RetrySkipReason;
  }>;
}

export async function retryFailedPaymentsUseCase(
  deps: RetryFailedPaymentsDeps,
  input: RetryFailedPaymentsInput = {},
): Promise<RetryFailedPaymentsOutput> {
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const maxAttempts = Math.min(
    Math.max(input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS, 1),
    MAX_ATTEMPTS_CAP,
  );
  const failed = await deps.paymentRepository.listFailed(limit);
  const output: RetryFailedPaymentsOutput = { evaluated: failed.length, retried: [], skipped: [] };

  for (const payment of failed) {
    const invoice = await deps.invoiceRepository.findById(payment.invoiceId);
    if (
      invoice === null ||
      (invoice.status !== 'issued' && invoice.status !== 'overdue') ||
      invoice.amountRial <= 0
    ) {
      output.skipped.push({
        invoiceId: payment.invoiceId,
        paymentId: payment.id,
        reason: 'invoice_not_payable',
      });
      continue;
    }

    const history = await deps.paymentRepository.findByInvoice(invoice.id);
    if (history.some((item) => item.status === 'initiated')) {
      output.skipped.push({
        invoiceId: invoice.id,
        paymentId: payment.id,
        reason: 'already_pending',
      });
      continue;
    }
    const failedAttempts = history.filter((item) => item.status === 'failed').length;
    if (failedAttempts >= maxAttempts) {
      output.skipped.push({
        invoiceId: invoice.id,
        paymentId: payment.id,
        reason: 'attempts_exhausted',
      });
      continue;
    }

    try {
      const intent = await deps.paymentGateway.createPaymentIntent({
        id: invoice.id,
        number: invoice.number,
        amountRial: invoice.amountRial,
      });
      const now = deps.clock.now();
      const retry = createPayment({
        id: deps.idGenerator.generate(),
        invoiceId: invoice.id,
        amountRial: invoice.amountRial,
        gatewayRef: intent.gatewayRef,
        createdAt: now,
      });
      await deps.paymentRepository.create(retry);
      output.retried.push({
        invoiceId: invoice.id,
        previousPaymentId: payment.id,
        paymentId: retry.id,
        gatewayRef: retry.gatewayRef,
        ...(intent.redirectUrl !== undefined ? { redirectUrl: intent.redirectUrl } : {}),
      });
    } catch {
      output.skipped.push({
        invoiceId: invoice.id,
        paymentId: payment.id,
        reason: 'gateway_error',
      });
    }
  }

  return output;
}
