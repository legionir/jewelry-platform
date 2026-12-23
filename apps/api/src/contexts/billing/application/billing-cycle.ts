/**
 * Billing context — use case «یک دور کامل خودکارسازی بیلینگ».
 *
 * یک دور شامل:
 * 1. `runSubscriptionRenewals`: اعمال قیمت‌های زمان‌بندی‌شدهٔ سررسیدشده،
 *    یادآوری پایان trial/دوره (اعلان + outbox)، صدور فاکتور دورهٔ بعد،
 *    نهایی‌سازی لغو در پایان دوره.
 * 2. `retryFailedPaymentsUseCase`: تلاش مجدد برای پرداخت‌های ناموفق پرداخت‌پذیر
 *    با سقف تلاش.
 *
 * این تابع را worker زمان‌بندی‌شده (`scripts/billing-worker.ts`) یا route
 * ops صدا می‌زند؛ هر دو بخش مستقل‌اند و خطای یکی مانع دیگری نمی‌شود.
 */

import type {
  Clock,
  IdGenerator,
  InvoiceRepository,
  PaymentGateway,
  PaymentRepository,
} from './ports.js';
import {
  runSubscriptionRenewals,
  type RunRenewalsDeps,
  type RunRenewalsInput,
  type RunRenewalsOutput,
} from './run-renewals.js';
import {
  retryFailedPaymentsUseCase,
  type RetryFailedPaymentsInput,
  type RetryFailedPaymentsOutput,
} from './retry-failed-payments.js';

export interface BillingCycleDeps extends RunRenewalsDeps {
  paymentRepository: PaymentRepository;
  paymentGateway: PaymentGateway;
}

export interface BillingCycleInput {
  renewals?: RunRenewalsInput;
  retries?: RetryFailedPaymentsInput;
}

export interface BillingCycleOutput {
  ranAt: Date;
  renewals: RunRenewalsOutput;
  retries: RetryFailedPaymentsOutput;
}

/** اجرای یک دور کامل خودکارسازی بیلینگ. */
export async function runBillingCycle(
  deps: BillingCycleDeps,
  input: BillingCycleInput = {},
): Promise<BillingCycleOutput> {
  const clock: Clock = deps.clock;
  const idGenerator: IdGenerator = deps.idGenerator;
  const renewals = await runSubscriptionRenewals(deps, input.renewals ?? {});
  const retries = await retryFailedPaymentsUseCase(
    {
      paymentRepository: deps.paymentRepository,
      invoiceRepository: deps.invoiceRepository as InvoiceRepository,
      paymentGateway: deps.paymentGateway,
      clock,
      idGenerator,
    },
    input.retries ?? {},
  );
  return { ranAt: clock.now(), renewals, retries };
}
