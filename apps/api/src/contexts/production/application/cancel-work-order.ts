/**
 * Production — use case «انصراف دستور کار».
 */

import { cancelWorkOrder, type WorkOrder } from '../domain/work-order.js';
import { WorkOrderNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case انصراف دستور کار. */
export interface CancelWorkOrderDeps extends RecordProductionAuditDeps {
  workOrderRepository: WorkOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case انصراف دستور کار. */
export interface CancelWorkOrderInput {
  organizationId: string;
  workOrderId: string;
  reason: string;
  actorId: string;
}

/** انصراف دستور کار با دلیل و ثبت audit. */
export async function cancelWorkOrderUseCase(
  deps: CancelWorkOrderDeps,
  input: CancelWorkOrderInput,
): Promise<WorkOrder> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  const updated = cancelWorkOrder(workOrder, input.reason, deps.clock.now());
  await deps.workOrderRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'work_order.cancelled',
    entityType: 'work_order',
    entityId: updated.id,
    actorId: input.actorId,
    details: { code: updated.code, reason: input.reason },
  });
  return updated;
}
