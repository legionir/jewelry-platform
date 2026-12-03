/**
 * Billing context — use case «لیست فاکتور‌های یک سازمان».
 */

import type { InvoiceRepository } from './ports.js';

/** وابستگی‌های use case لیست فاکتور. */
export interface ListInvoicesDeps {
  invoiceRepository: InvoiceRepository;
}

/** اجرای use case لیست فاکتور. */
export async function listInvoices(
  deps: ListInvoicesDeps,
  organizationId: string,
): Promise<Array<{
  id: string;
  organizationId: string;
  subscriptionId: string;
  number: string;
  amountRial: number;
  status: string;
  issuedAt: Date | null;
  dueAt: Date | null;
  paidAt: Date | null;
  paymentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}>> {
  const invoices = await deps.invoiceRepository.findByOrganization(
    organizationId,
  );
  return invoices.map((inv) => ({
    id: inv.id,
    organizationId: inv.organizationId,
    subscriptionId: inv.subscriptionId,
    number: inv.number,
    amountRial: inv.amountRial,
    status: inv.status,
    issuedAt: inv.issuedAt,
    dueAt: inv.dueAt,
    paidAt: inv.paidAt,
    paymentId: inv.paymentId,
    createdAt: inv.createdAt,
    updatedAt: inv.updatedAt,
  }));
}
