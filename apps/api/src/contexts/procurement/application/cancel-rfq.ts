/**
 * Procurement — use case «انصراف RFQ» (draft/submitted → cancelled).
 */

import { transitionRfqStatus, type Rfq } from '../domain/rfq.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, RfqRepository } from './ports.js';

/** وابستگی‌های use case انصراف RFQ. */
export interface CancelRfqDeps {
  rfqRepository: RfqRepository;
  clock: Clock;
}

/** ورودی use case انصراف RFQ. */
export interface CancelRfqInput {
  organizationId: string;
  rfqId: string;
  reason: string;
}

/** انصراف RFQ با دلیل. */
export async function cancelRfqUseCase(deps: CancelRfqDeps, input: CancelRfqInput): Promise<Rfq> {
  const rfq = await deps.rfqRepository.findById(input.organizationId, input.rfqId);
  if (rfq === null) {
    throw new DocumentNotFoundError('RFQ', input.rfqId);
  }
  const updated = transitionRfqStatus(rfq, 'cancelled', {
    changedAt: deps.clock.now(),
    cancelReason: input.reason,
  });
  return deps.rfqRepository.save(updated);
}
