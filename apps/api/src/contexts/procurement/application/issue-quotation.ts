/**
 * Procurement — use case «صدور نقل‌قول (Quotation)» توسط تأمین‌کننده.
 *
 * تأمین‌کننده در پاسخ به یک RFQ ثبت‌شده نقل‌قول صادر می‌کند. قیمت/شرایط در
 * لحظهٔ صدور snapshot می‌شود.
 */

import { createQuotation, transitionQuotationStatus, type Quotation } from '../domain/quotation.js';
import { DocumentNotFoundError, DuplicateDocumentCodeError, InvalidDocumentStateError } from '../domain/errors.js';
import type { Clock, IdGenerator, QuotationRepository, RfqRepository } from './ports.js';

/** وابستگی‌های use case صدور نقل‌قول. */
export interface IssueQuotationDeps {
  quotationRepository: QuotationRepository;
  rfqRepository: RfqRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case صدور نقل‌قول. */
export interface IssueQuotationInput {
  organizationId: string;
  rfqId: string;
  code: string;
  validUntil?: Date | null;
  terms?: string | null;
  lines: {
    skuId: string;
    quantity: string;
    unitPriceRial: string;
  }[];
}

/** صدور نقل‌قول در وضعیت draft. */
export async function issueQuotationUseCase(deps: IssueQuotationDeps, input: IssueQuotationInput): Promise<Quotation> {
  const rfq = await deps.rfqRepository.findByIdAsParty(input.organizationId, input.rfqId);
  if (rfq === null) {
    throw new DocumentNotFoundError('RFQ', input.rfqId);
  }
  if (rfq.status !== 'submitted') {
    throw new InvalidDocumentStateError('نقل‌قول فقط برای RFQ ثبت‌شده (submitted) قابل صدور است.');
  }
  const existing = await deps.quotationRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateDocumentCodeError('Quotation', input.code);
  }
  const quotation = createQuotation({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    rfqId: input.rfqId,
    buyerOrganizationId: rfq.organizationId,
    code: input.code,
    validUntil: input.validUntil ?? null,
    terms: input.terms ?? null,
    lines: input.lines.map((line) => ({
      lineId: deps.idGenerator.generate(),
      ...line,
    })),
    createdAt: deps.clock.now(),
  });
  // صدور: انتقال از draft به issued (validUntil الزامی است).
  const issued = transitionQuotationStatus(quotation, 'issued', { changedAt: deps.clock.now() });
  return deps.quotationRepository.create(issued);
}
