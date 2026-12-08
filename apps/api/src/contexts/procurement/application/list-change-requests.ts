/**
 * Procurement — use case «فهرست درخواست‌های تغییر» در scope سازمان.
 */

import type { ChangeRequest, ChangeRequestStatus } from '../domain/change-request.js';
import type { ChangeRequestRepository } from './ports.js';

/** وابستگی‌های use case فهرست درخواست‌های تغییر. */
export interface ListChangeRequestsDeps {
  changeRequestRepository: ChangeRequestRepository;
}

/** ورودی use case فهرست درخواست‌های تغییر. */
export interface ListChangeRequestsInput {
  organizationId: string;
  status?: ChangeRequestStatus;
  purchaseOrderId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست درخواست‌های تغییر سازمان جاری. */
export async function listChangeRequests(
  deps: ListChangeRequestsDeps,
  input: ListChangeRequestsInput,
): Promise<{ items: ChangeRequest[]; total: number }> {
  return deps.changeRequestRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.purchaseOrderId === undefined ? {} : { purchaseOrderId: input.purchaseOrderId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
