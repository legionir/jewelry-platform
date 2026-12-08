/**
 * Procurement — use case «ارسال/ثبت RFQ» (draft → submitted).
 */

import { transitionRfqStatus, type Rfq } from '../domain/rfq.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, RfqRepository } from './ports.js';

/** وابستگی‌های use case ثبت RFQ. */
export interface SubmitRfqDeps {
  rfqRepository: RfqRepository;
  clock: Clock;
}

/** ورودی use case ثبت RFQ. */
export interface SubmitRfqInput {
  organizationId: string;
  rfqId: string;
}

/** ثبت RFQ و بازگرداندن سند به‌روز. */
export async function submitRfqUseCase(deps: SubmitRfqDeps, input: SubmitRfqInput): Promise<Rfq> {
  const rfq = await deps.rfqRepository.findById(input.organizationId, input.rfqId);
  if (rfq === null) {
    throw new DocumentNotFoundError('RFQ', input.rfqId);
  }
  const updated = transitionRfqStatus(rfq, 'submitted', { changedAt: deps.clock.now() });
  return deps.rfqRepository.save(updated);
}
