/**
 * Procurement — use case «پذیرش نقل‌قول» (issued → accepted).
 *
 * پذیرش نقل‌قول توسط خریدار، گام قبل از ساخت سفارش خرید است.
 */

import { transitionQuotationStatus, type Quotation } from '../domain/quotation.js';
import { DocumentNotFoundError, InvalidDocumentStateError } from '../domain/errors.js';
import type { Clock, QuotationRepository } from './ports.js';

/** وابستگی‌های use case پذیرش نقل‌قول. */
export interface AcceptQuotationDeps {
  quotationRepository: QuotationRepository;
  clock: Clock;
}

/** ورودی use case پذیرش نقل‌قول. */
export interface AcceptQuotationInput {
  organizationId: string;
  quotationId: string;
  note?: string | null;
}

/** پذیرش نقل‌قول. */
export async function acceptQuotationUseCase(deps: AcceptQuotationDeps, input: AcceptQuotationInput): Promise<Quotation> {
  const quotation = await deps.quotationRepository.findByIdAsParty(input.organizationId, input.quotationId);
  if (quotation === null) {
    throw new DocumentNotFoundError('Quotation', input.quotationId);
  }
  if (quotation.status !== 'issued') {
    throw new InvalidDocumentStateError('فقط نقل‌قول صادرشده (issued) قابل پذیرش است.');
  }
  const updated = transitionQuotationStatus(quotation, 'accepted', {
    changedAt: deps.clock.now(),
    note: input.note ?? null,
  });
  return deps.quotationRepository.save(updated);
}
