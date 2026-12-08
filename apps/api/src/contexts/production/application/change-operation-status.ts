/**
 * Production — use case «تغییر وضعیت یک عملیات دستور کار» (شروع/تکمیل).
 */

import { allOperationsCompleted, changeOperationStatus, completeWorkOrder, type WorkOrder } from '../domain/work-order.js';
import { WorkOrderNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case تغییر وضعیت عملیات. */
export interface ChangeOperationStatusDeps extends RecordProductionAuditDeps {
  workOrderRepository: WorkOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case تغییر وضعیت عملیات. */
export interface ChangeOperationStatusInput {
  organizationId: string;
  workOrderId: string;
  sequence: number;
  to: 'in_progress' | 'completed';
  actorId: string;
}

/** تغییر وضعیت عملیات و ثبت audit؛ در صورت تکمیل آخرین عملیات، دستور کار کامل می‌شود. */
export async function changeOperationStatusUseCase(
  deps: ChangeOperationStatusDeps,
  input: ChangeOperationStatusInput,
): Promise<WorkOrder> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }

  const updated = changeOperationStatus(workOrder, {
    sequence: input.sequence,
    to: input.to,
    changedAt: deps.clock.now(),
  });

  let final = updated;
  if (input.to === 'completed' && allOperationsCompleted(updated)) {
    final = completeWorkOrder(updated, deps.clock.now());
  }

  await deps.workOrderRepository.save(final);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'work_order.operation_status_changed',
    entityType: 'work_order',
    entityId: final.id,
    actorId: input.actorId,
    details: { sequence: input.sequence, status: input.to, workOrderStatus: final.status },
  });
  return final;
}
