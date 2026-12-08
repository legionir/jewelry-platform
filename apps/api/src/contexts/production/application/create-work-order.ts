/**
 * Production — use case «ساخت دستور کار» از یک دستور تولید منتشرشده.
 *
 * دستور کار از snapshot routing دستور تولیدِ منتشرشده ساخته می‌شود؛ عملیات‌ها
 * از همان نسخهٔ routing کپی می‌شوند تا تغییر نسخهٔ master بعدی روی دستور کار
 * اثر نگذارد.
 */

import { createWorkOrder, type WorkOrder } from '../domain/work-order.js';
import { ProductionOrderNotFoundError, InvalidWorkOrderError, RoutingRequiredForReleaseError } from '../domain/errors.js';
import type { Clock, IdGenerator, ProductionOrderRepository, RoutingRepository, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ساخت دستور کار. */
export interface CreateWorkOrderDeps extends RecordProductionAuditDeps {
  productionOrderRepository: ProductionOrderRepository;
  routingRepository: RoutingRepository;
  workOrderRepository: WorkOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت دستور کار. */
export interface CreateWorkOrderInput {
  organizationId: string;
  code: string;
  productionOrderId: string;
  actorId: string;
}

/** ساخت دستور کار از دستور تولید منتشرشده و ثبت audit. */
export async function createWorkOrderUseCase(
  deps: CreateWorkOrderDeps,
  input: CreateWorkOrderInput,
): Promise<WorkOrder> {
  const order = await deps.productionOrderRepository.findById(input.organizationId, input.productionOrderId);
  if (order === null) {
    throw new ProductionOrderNotFoundError(input.productionOrderId);
  }
  if (order.status !== 'released' && order.status !== 'in_progress') {
    throw new InvalidWorkOrderError(
      `ساخت دستور کار فقط برای دستور تولید منتشرشده مجاز است (وضعیت فعلی: ${order.status}).`,
    );
  }
  if (order.routingVersionId === null) {
    throw new RoutingRequiredForReleaseError(order.productId);
  }
  const routing = await deps.routingRepository.findById(input.organizationId, order.routingVersionId);
  if (routing === null) {
    throw new RoutingRequiredForReleaseError(order.productId);
  }

  const workOrder = createWorkOrder({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    productionOrderId: order.id,
    operations: routing.operations,
    createdAt: deps.clock.now(),
  });

  await deps.workOrderRepository.create(workOrder);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'work_order.created',
    entityType: 'work_order',
    entityId: workOrder.id,
    actorId: input.actorId,
    details: { code: workOrder.code, productionOrderId: order.id },
  });
  return workOrder;
}
