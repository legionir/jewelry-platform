/**
 * Billing context — entity پرداخت و عملیات چرخه حیات آن.
 *
 * مبلغ فقط integer ریال (BIGINT) است؛ هرگز float.
 */

/** وضعیت پرداخت. */
export type PaymentStatus = 'initiated' | 'succeeded' | 'failed' | 'refunded';

/** entity پرداخت. */
export interface Payment {
  readonly id: string;
  readonly invoiceId: string;
  readonly amountRial: number; // integer BIGINT, never float
  readonly status: PaymentStatus;
  readonly gatewayRef: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** ورودی ساخت پرداخت. */
export interface CreatePaymentInput {
  id: string;
  invoiceId: string;
  amountRial: number;
  gatewayRef: string;
  createdAt?: Date;
}

/**
 * ساخت پرداخت در حالت initiated.
 */
export function createPayment(input: CreatePaymentInput): Payment {
  if (
    typeof input.amountRial !== 'number' ||
    !Number.isInteger(input.amountRial) ||
    input.amountRial < 0
  ) {
    throw new Error('amountRial باید عدد صحیح غیرمنفی باشد.');
  }

  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    invoiceId: input.invoiceId,
    amountRial: input.amountRial,
    status: 'initiated',
    gatewayRef: input.gatewayRef,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * علامت‌گذاری پرداخت به عنوان موفق.
 * idempotent: اگر قبلاً succeeded بود، دوباره اعمال نمی‌شود.
 */
export function markSucceeded(_input: { id: string }, payment: Payment): Payment {
  if (payment.status === 'succeeded') {
    return payment; // idempotent
  }
  return {
    ...payment,
    status: 'succeeded',
    updatedAt: new Date(),
  };
}

/**
 * علامت‌گذاری پرداخت به عنوان ناموفق.
 * idempotent: اگر قبلاً failed بود، دوباره اعمال نمی‌شود.
 */
export function markFailed(_input: { id: string }, payment: Payment): Payment {
  if (payment.status === 'failed') {
    return payment; // idempotent
  }
  return {
    ...payment,
    status: 'failed',
    updatedAt: new Date(),
  };
}
