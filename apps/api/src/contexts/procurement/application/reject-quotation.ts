/**
 * Procurement — use case «رد نقل‌قول» (issued/draft → rejected).
 */

import { transitionQuotationStatus, type Quotation } from '../domain/quotation.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, QuotationRepository } from './ports.js';

/** وابستگی‌های use case رد نقل‌قول. */
export interface RejectQuotationDeps {
  quotationRepository: QuotationRepository;
  clock: Clock;
}

/** ورودی use case رد نقل‌قول. */
export interface RejectQuotationInput {
  organizationId: string;
  quotationId: string;
  note?: string | null;
}

/** رد نقل‌قول. */
export async function rejectQuotationUseCase(deps: RejectQuotationDeps, input: RejectQuotationInput): Promise<Quotation> {
  const quotation = await deps.quotationRepository.findByIdAsParty(input.organizationId, input.quotationId);
  if (quotation === null) {
    throw new DocumentNotFoundError('Quotation', input.quotationId);
  }
  const updated = transitionQuotationStatus(quotation, 'rejected', {
    changedAt: deps.clock.now(),
    note: input.note ?? null,
  });
  return deps.quotationRepository.save(updated);
}
