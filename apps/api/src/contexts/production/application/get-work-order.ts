/**
 * Production — use case «دریافت یک دستور کار».
 */

import type { WorkOrder } from '../domain/work-order.js';
import { WorkOrderNotFoundError } from '../domain/errors.js';
import type { WorkOrderRepository } from './ports.js';

/** وابستگی‌های use case دریافت دستور کار. */
export interface GetWorkOrderDeps {
  workOrderRepository: WorkOrderRepository;
}

/** ورودی use case دریافت دستور کار. */
export interface GetWorkOrderInput {
  organizationId: string;
  workOrderId: string;
}

/** دریافت دستور کار یا خطای not found. */
export async function getWorkOrder(
  deps: GetWorkOrderDeps,
  input: GetWorkOrderInput,
): Promise<WorkOrder> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  return workOrder;
}
