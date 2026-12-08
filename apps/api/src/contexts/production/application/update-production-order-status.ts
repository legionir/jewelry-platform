/**
 * Production — use case «تغییر وضعیت دستور تولید».
 *
 * قاعده: هر تغییر وضعیت audit می‌شود؛ انصراف بدون دلیل رد می‌شود و بستن
 * فقط از وضعیت completed مجاز است (در دامنه اعمال می‌شود).
 */

import {
  changeProductionOrderStatus,
  type ProductionOrder,
  type ProductionOrderStatus,
} from '../domain/production-order.js';
import { ProductionOrderNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, ProductionOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case تغییر وضعیت. */
export interface UpdateProductionOrderStatusDeps extends RecordProductionAuditDeps {
  productionOrderRepository: ProductionOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case تغییر وضعیت. */
export interface UpdateProductionOrderStatusInput {
  organizationId: string;
  productionOrderId: string;
  status: ProductionOrderStatus;
  actorId: string;
  /** دلیل — برای انصراف الزامی است. */
  reason?: string | null;
}

/** تغییر وضعیت دستور تولید و ثبت audit. */
export async function updateProductionOrderStatusUseCase(
  deps: UpdateProductionOrderStatusDeps,
  input: UpdateProductionOrderStatusInput,
): Promise<ProductionOrder> {
  const order = await deps.productionOrderRepository.findById(
    input.organizationId,
    input.productionOrderId,
  );
  if (order === null) {
    throw new ProductionOrderNotFoundError(input.productionOrderId);
  }

  const previousStatus = order.status;
  const updated = changeProductionOrderStatus(order, {
    to: input.status,
    changedAt: deps.clock.now(),
    reason: input.reason ?? null,
  });
  const saved = await deps.productionOrderRepository.save(updated);

  const action =
    saved.status === 'cancelled'
      ? 'production_order.cancelled'
      : saved.status === 'closed'
        ? 'production_order.closed'
        : 'production_order.status_changed';

  await recordProductionAudit(deps, {
    organizationId: saved.organizationId,
    action,
    entityType: 'production_order',
    entityId: saved.id,
    actorId: input.actorId,
    details: {
      from: previousStatus,
      to: saved.status,
      ...(saved.cancelReason === null ? {} : { reason: saved.cancelReason }),
    },
  });

  return saved;
}
