/**
 * Procurement — use case «ساخت RFQ» در وضعیت draft.
 */

import { createRfq, type Rfq, type RfqLine } from '../domain/rfq.js';
import { DuplicateDocumentCodeError } from '../domain/errors.js';
import type { Clock, IdGenerator, RfqRepository } from './ports.js';

/** وابستگی‌های use case ساخت RFQ. */
export interface CreateRfqDeps {
  rfqRepository: RfqRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت RFQ. */
export interface CreateRfqInput {
  organizationId: string;
  sourceOrganizationId: string;
  code: string;
  requestedDeliveryDate?: Date | null;
  notes?: string | null;
  lines: RfqLine[];
}

/** ساخت RFQ در وضعیت draft. */
export async function createRfqUseCase(deps: CreateRfqDeps, input: CreateRfqInput): Promise<Rfq> {
  const existing = await deps.rfqRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateDocumentCodeError('RFQ', input.code);
  }
  const rfq = createRfq({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    sourceOrganizationId: input.sourceOrganizationId,
    code: input.code,
    requestedDeliveryDate: input.requestedDeliveryDate ?? null,
    notes: input.notes ?? null,
    lines: input.lines,
    createdAt: deps.clock.now(),
  });
  return deps.rfqRepository.create(rfq);
}
