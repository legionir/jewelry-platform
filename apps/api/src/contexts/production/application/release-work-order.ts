/**
 * Production — use case «انتشار دستور کار» (draft → released).
 */

import { releaseWorkOrder, type WorkOrder } from '../domain/work-order.js';
import { WorkOrderNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case انتشار دستور کار. */
export interface ReleaseWorkOrderDeps extends RecordProductionAuditDeps {
  workOrderRepository: WorkOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case انتشار دستور کار. */
export interface ReleaseWorkOrderInput {
  organizationId: string;
  workOrderId: string;
  actorId: string;
}

/** انتشار دستور کار و ثبت audit. */
export async function releaseWorkOrderUseCase(
  deps: ReleaseWorkOrderDeps,
  input: ReleaseWorkOrderInput,
): Promise<WorkOrder> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  const updated = releaseWorkOrder(workOrder, deps.clock.now());
  await deps.workOrderRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'work_order.released',
    entityType: 'work_order',
    entityId: updated.id,
    actorId: input.actorId,
    details: { code: updated.code },
  });
  return updated;
}
