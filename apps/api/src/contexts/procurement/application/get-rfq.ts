/**
 * Procurement — use case «دریافت یک RFQ» در scope سازمان.
 */

import type { Rfq } from '../domain/rfq.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { RfqRepository } from './ports.js';

/** وابستگی‌های use case دریافت RFQ. */
export interface GetRfqDeps {
  rfqRepository: RfqRepository;
}

/** ورودی use case دریافت RFQ. */
export interface GetRfqInput {
  organizationId: string;
  rfqId: string;
}

/** دریافت RFQ یا not found. */
export async function getRfq(deps: GetRfqDeps, input: GetRfqInput): Promise<Rfq> {
  const rfq = await deps.rfqRepository.findById(input.organizationId, input.rfqId);
  if (rfq === null) {
    throw new DocumentNotFoundError('RFQ', input.rfqId);
  }
  return rfq;
}
