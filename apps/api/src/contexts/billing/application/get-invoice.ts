/**
 * Billing context — use case «خواندن فاکتور».
 */

import { InvoiceNotFoundError } from '../domain/errors.js';
import type { InvoiceRepository } from './ports.js';

/** خروجی use case. */
export type GetInvoiceOutput = {
  id: string;
  organizationId: string;
  subscriptionId: string;
  number: string;
  amountRial: number;
  status: 'draft' | 'issued' | 'paid' | 'void' | 'overdue';
  issuedAt: Date | null;
  dueAt: Date | null;
  paidAt: Date | null;
  paymentId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** وابستگی‌های use case خواندن فاکتور. */
export interface GetInvoiceDeps {
  invoiceRepository: InvoiceRepository;
}

/** اجرای use case خواندن فاکتور با شناسه. */
export async function getInvoice(
  deps: GetInvoiceDeps,
  id: string,
): Promise<GetInvoiceOutput> {
  const invoice = await deps.invoiceRepository.findById(id);
  if (invoice === null) {
    throw new InvoiceNotFoundError(id);
  }
  return {
    id: invoice.id,
    organizationId: invoice.organizationId,
    subscriptionId: invoice.subscriptionId,
    number: invoice.number,
    amountRial: invoice.amountRial,
    status: invoice.status,
    issuedAt: invoice.issuedAt,
    dueAt: invoice.dueAt,
    paidAt: invoice.paidAt,
    paymentId: invoice.paymentId,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}
