/**
 * Production — use case «فهرست دستورهای کار».
 */

import type { WorkOrder, WorkOrderStatus } from '../domain/work-order.js';
import type { WorkOrderRepository } from './ports.js';

/** وابستگی‌های use case فهرست دستورهای کار. */
export interface ListWorkOrdersDeps {
  workOrderRepository: WorkOrderRepository;
}

/** ورودی use case فهرست دستورهای کار. */
export interface ListWorkOrdersInput {
  organizationId: string;
  status?: WorkOrderStatus;
  productionOrderId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست دستورهای کار سازمان جاری با فیلتر اختیاری. */
export async function listWorkOrders(
  deps: ListWorkOrdersDeps,
  input: ListWorkOrdersInput,
): Promise<{ items: WorkOrder[]; total: number }> {
  return deps.workOrderRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.productionOrderId === undefined ? {} : { productionOrderId: input.productionOrderId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
