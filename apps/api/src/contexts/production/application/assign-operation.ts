/**
 * Production — use case «تخصیص عملیات به استادکار/پیمانکار».
 *
 * قاعده: استادکار باید مهارت نوع عملیات را داشته باشد و عملیات در وضعیت pending
 * باشد (در دامنه اعمال می‌شود).
 */

import { assignOperation, type WorkOrder } from '../domain/work-order.js';
import { hasSkill } from '../domain/karigar.js';
import { KarigarNotFoundError, KarigarNotSkilledError, WorkOrderNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, KarigarRepository, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case تخصیص عملیات. */
export interface AssignOperationDeps extends RecordProductionAuditDeps {
  workOrderRepository: WorkOrderRepository;
  karigarRepository: KarigarRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case تخصیص عملیات. */
export interface AssignOperationInput {
  organizationId: string;
  workOrderId: string;
  sequence: number;
  karigarId: string;
  actorId: string;
}

/** تخصیص عملیات به استادکار و ثبت audit. */
export async function assignOperationUseCase(
  deps: AssignOperationDeps,
  input: AssignOperationInput,
): Promise<WorkOrder> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  const karigar = await deps.karigarRepository.findById(input.organizationId, input.karigarId);
  if (karigar === null) {
    throw new KarigarNotFoundError(input.karigarId);
  }

  const operation = workOrder.operations.find((op) => op.sequence === input.sequence);
  if (operation === undefined) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  if (!hasSkill(karigar, operation.operationType)) {
    throw new KarigarNotSkilledError(karigar.code, operation.operationType);
  }

  const updated = assignOperation(workOrder, {
    sequence: input.sequence,
    karigarId: input.karigarId,
  });
  await deps.workOrderRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'work_order.operation_status_changed',
    entityType: 'work_order',
    entityId: updated.id,
    actorId: input.actorId,
    details: { sequence: input.sequence, karigarId: input.karigarId, status: 'assigned' },
  });
  return updated;
}
