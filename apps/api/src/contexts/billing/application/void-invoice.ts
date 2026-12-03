/**
 * Billing context — use case «لغو فاکتور» (issued → void).
 */

import { InvoiceNotFoundError } from '../domain/errors.js';
import { voidInvoice } from '../domain/invoice.js';
import type { InvoiceRepository } from './ports.js';

/** وابستگی‌های use case لغو فاکتور. */
export interface VoidInvoiceDeps {
  invoiceRepository: InvoiceRepository;
}

/** ورودی use case. */
export interface VoidInvoiceInput {
  id: string;
}

/** اجرای use case لغو فاکتور. */
export async function voidInvoiceUseCase(
  deps: VoidInvoiceDeps,
  input: VoidInvoiceInput,
): Promise<{ id: string; status: 'void' }> {
  const invoice = await deps.invoiceRepository.findById(input.id);
  if (invoice === null) {
    throw new InvoiceNotFoundError(input.id);
  }

  const voided = voidInvoice({ id: invoice.id }, invoice);
  await deps.invoiceRepository.update(voided);

  return { id: voided.id, status: voided.status as 'void' };
}
