/**
 * Billing context — use case «صدور فاکتور» (draft → issued).
 *
 * مبلغ فقط integer ریال است؛ هرگز float.
 */

import {
  InvoiceNotFoundError,
  InvalidInvoiceAmountError,
  SubscriptionNotFoundError,
} from '../domain/errors.js';
import {
  createInvoice,
  generateInvoiceNumber,
  issueInvoice,
  type Invoice,
} from '../domain/invoice.js';
import type {
  InvoiceRepository,
  SubscriptionRepository,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case صدور فاکتور. */
export interface IssueInvoiceDeps {
  invoiceRepository: InvoiceRepository;
  subscriptionRepository: SubscriptionRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface IssueInvoiceInput {
  organizationId: string;
  subscriptionId: string;
  amountRial: number;
  dueAt?: Date | null;
}

/** خروجی use case. */
export interface IssueInvoiceOutput {
  id: string;
  organizationId: string;
  subscriptionId: string;
  number: string;
  amountRial: number;
  status: 'issued';
  issuedAt: Date | null;
  dueAt: Date | null;
  paidAt: Date | null;
  paymentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** اجرای use case صدور فاکتور. */
export async function issueInvoiceUseCase(
  deps: IssueInvoiceDeps,
  input: IssueInvoiceInput,
): Promise<IssueInvoiceOutput> {
  // Validate amount: integer ریال، غیرمنفی
  if (
    typeof input.amountRial !== 'number' ||
    !Number.isInteger(input.amountRial) ||
    input.amountRial < 0
  ) {
    throw new InvalidInvoiceAmountError(input.amountRial);
  }

  // Verify subscription exists and belongs to organization
  const subscription = await deps.subscriptionRepository.findById(
    input.subscriptionId,
  );
  if (subscription === null) {
    throw new SubscriptionNotFoundError(input.subscriptionId);
  }
  if (subscription.organizationId !== input.organizationId) {
    throw new InvoiceNotFoundError(input.subscriptionId);
  }

  // Generate unique invoice number: INV-YYYY-NNNN
  // در پایگاه‌داده واقعی از sequence سراسری استفاده می‌شود (بدون race و
  // برخورد بین سازمان‌ها)؛ در in-memory همان شمارش قبلی حفظ می‌شود.
  const sequence =
    deps.invoiceRepository.nextSequence !== undefined
      ? await deps.invoiceRepository.nextSequence()
      : (await deps.invoiceRepository.findByOrganization(input.organizationId)).length + 1;
  const number = generateInvoiceNumber(sequence);

  const now = deps.clock.now();

  // Create draft invoice
  const draft: Invoice = createInvoice({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    subscriptionId: input.subscriptionId,
    amountRial: input.amountRial,
    number,
    dueAt: input.dueAt ?? null,
    createdAt: now,
  });

  // Issue (draft → issued)
  const issued = issueInvoice({ id: draft.id }, draft);

  // Persist
  const saved = await deps.invoiceRepository.create(issued);

  return {
    id: saved.id,
    organizationId: saved.organizationId,
    subscriptionId: saved.subscriptionId,
    number: saved.number,
    amountRial: saved.amountRial,
    status: saved.status as 'issued',
    issuedAt: saved.issuedAt,
    dueAt: saved.dueAt,
    paidAt: saved.paidAt,
    paymentId: saved.paymentId,
    createdAt: saved.createdAt,
    updatedAt: saved.updatedAt,
  };
}
