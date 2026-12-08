/**
 * Procurement — use case «فهرست RFQها» در scope سازمان.
 */

import type { Rfq, RfqStatus } from '../domain/rfq.js';
import type { RfqRepository } from './ports.js';

/** وابستگی‌های use case فهرست RFQها. */
export interface ListRfqsDeps {
  rfqRepository: RfqRepository;
}

/** ورودی use case فهرست RFQها. */
export interface ListRfqsInput {
  organizationId: string;
  status?: RfqStatus;
  sourceOrganizationId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست RFQهای سازمان جاری. */
export async function listRfqs(
  deps: ListRfqsDeps,
  input: ListRfqsInput,
): Promise<{ items: Rfq[]; total: number }> {
  return deps.rfqRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.sourceOrganizationId === undefined ? {} : { sourceOrganizationId: input.sourceOrganizationId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
