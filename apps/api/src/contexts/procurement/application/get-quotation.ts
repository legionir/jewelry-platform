/**
 * Procurement — use case «دریافت یک نقل‌قول» در scope سازمان.
 */

import type { Quotation } from '../domain/quotation.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { QuotationRepository } from './ports.js';

/** وابستگی‌های use case دریافت نقل‌قول. */
export interface GetQuotationDeps {
  quotationRepository: QuotationRepository;
}

/** ورودی use case دریافت نقل‌قول. */
export interface GetQuotationInput {
  organizationId: string;
  quotationId: string;
}

/** دریافت نقل‌قول یا not found. */
export async function getQuotation(deps: GetQuotationDeps, input: GetQuotationInput): Promise<Quotation> {
  const quotation = await deps.quotationRepository.findById(input.organizationId, input.quotationId);
  if (quotation === null) {
    throw new DocumentNotFoundError('Quotation', input.quotationId);
  }
  return quotation;
}
