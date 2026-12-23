/**
 * Billing context — entity فاکتور و عملیات چرخه حیات آن.
 *
 * مبلغ فقط integer ریال (BIGINT) است؛ هرگز float.
 */

import { InvalidTransitionError } from './errors.js';

/** وضعیت فاکتور. */
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'void' | 'overdue';

/** entity فاکتور. */
export interface Invoice {
  readonly id: string;
  readonly organizationId: string;
  readonly subscriptionId: string;
  readonly number: string;
  readonly amountRial: number; // integer BIGINT, never float
  readonly status: InvoiceStatus;
  readonly issuedAt: Date | null;
  readonly dueAt: Date | null;
  readonly paidAt: Date | null;
  readonly paymentId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** ورودی ساخت فاکتور (draft). */
export interface CreateInvoiceInput {
  id: string;
  organizationId: string;
  subscriptionId: string;
  amountRial: number;
  number?: string;
  dueAt?: Date | null;
  createdAt?: Date;
}

/** ورودی صدور فاکتور (draft → issued). */
export interface IssueInvoiceInput {
  id: string;
  issuedAt?: Date;
}

/** ورودی علامت‌گذاری پرداخت شده. */
export interface MarkPaidInput {
  id: string;
  paymentId: string;
  paidAt?: Date;
}

/** ورودی لغو فاکتور. */
export interface VoidInvoiceInput {
  id: string;
}

/** ورودی علامت‌گذاری过due. */
export interface MarkOverdueInput {
  id: string;
}

/** تولید شماره فاکتور یکتا: INV-YYYY-NNNN. */
export function generateInvoiceNumber(sequence: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequence).padStart(4, '0');
  return `INV-${year}-${padded}`;
}

/**
 * ساخت فاکتور در حالت draft.
 * amountRial باید عدد صحیح غیرمنفی باشد.
 */
export function createInvoice(input: CreateInvoiceInput): Invoice {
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
    organizationId: input.organizationId,
    subscriptionId: input.subscriptionId,
    number: input.number ?? generateInvoiceNumber(0),
    amountRial: input.amountRial,
    status: 'draft',
    issuedAt: null,
    dueAt: input.dueAt ?? null,
    paidAt: null,
    paymentId: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * صدور فاکتور (draft → issued).
 * فقط فاکتورهای در حالت draft قابل صدور هستند.
 */
export function issueInvoice(input: IssueInvoiceInput, invoice: Invoice): Invoice {
  if (invoice.status !== 'draft') {
    throw new InvalidTransitionError(invoice.status, 'issued', 'issueInvoice');
  }

  const now = input.issuedAt ?? new Date();
  return {
    ...invoice,
    status: 'issued',
    issuedAt: now,
    updatedAt: now,
  };
}

/**
 * علامت‌گذاری فاکتور به عنوان پرداخت شده (issued → paid).
 * idempotent: اگر قبلاً paid بود، دوباره paid نمی‌شود و همان فاکتور برگردانده می‌شود.
 */
export function markPaid(input: MarkPaidInput, invoice: Invoice): Invoice {
  if (invoice.status === 'paid') {
    return invoice; // idempotent
  }
  if (invoice.status !== 'issued' && invoice.status !== 'overdue') {
    throw new InvalidTransitionError(invoice.status, 'paid', 'markPaid');
  }

  const now = input.paidAt ?? new Date();
  return {
    ...invoice,
    status: 'paid',
    paidAt: now,
    paymentId: input.paymentId,
    updatedAt: now,
  };
}

/**
 * لغو فاکتور (issued/overdue → void).
 */
export function voidInvoice(_input: VoidInvoiceInput, invoice: Invoice): Invoice {
  if (invoice.status !== 'issued' && invoice.status !== 'overdue') {
    throw new InvalidTransitionError(invoice.status, 'void', 'voidInvoice');
  }
  return {
    ...invoice,
    status: 'void',
    updatedAt: new Date(),
  };
}

/**
 * علامت‌گذاری فاکتور به عنوان过due.
 */
export function markOverdue(_input: MarkOverdueInput, invoice: Invoice): Invoice {
  if (invoice.status === 'paid' || invoice.status === 'void') {
    throw new InvalidTransitionError(invoice.status, 'overdue', 'markOverdue');
  }
  return {
    ...invoice,
    status: 'overdue',
    updatedAt: new Date(),
  };
}
