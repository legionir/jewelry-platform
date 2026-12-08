/**
 * Procurement — use case «فهرست نقل‌قول‌ها» در scope سازمان.
 */

import type { Quotation, QuotationStatus } from '../domain/quotation.js';
import type { QuotationRepository } from './ports.js';

/** وابستگی‌های use case فهرست نقل‌قول‌ها. */
export interface ListQuotationsDeps {
  quotationRepository: QuotationRepository;
}

/** ورودی use case فهرست نقل‌قول‌ها. */
export interface ListQuotationsInput {
  organizationId: string;
  status?: QuotationStatus;
  rfqId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست نقل‌قول‌های سازمان جاری. */
export async function listQuotations(
  deps: ListQuotationsDeps,
  input: ListQuotationsInput,
): Promise<{ items: Quotation[]; total: number }> {
  return deps.quotationRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.rfqId === undefined ? {} : { rfqId: input.rfqId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
