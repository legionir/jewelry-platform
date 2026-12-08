/**
 * Procurement — use case «انتقال وضعیت سفارش خرید» با اعتبارسنجی و دلیل.
 *
 * اسناد دوطرفه: هر انتقال وضعیت روی آینهٔ سند (SalesOrder) در دفتر فروشنده
 * نیز اعمال می‌شود تا وضعیت مشترک طرفین همیشه همگام بماند.
 */

import { transitionPurchaseOrderStatus, type PurchaseOrder, type PurchaseOrderStatus } from '../domain/purchase-order.js';
import { transitionSalesOrderStatus } from '../domain/sales-order.js';
import { DocumentNotFoundError, InvalidStatusTransitionError } from '../domain/errors.js';
import type { Clock, PurchaseOrderRepository, SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case انتقال وضعیت سفارش خرید. */
export interface TransitionPurchaseOrderDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
  salesOrderRepository?: SalesOrderRepository;
  clock: Clock;
}

/** ورودی use case انتقال وضعیت سفارش خرید. */
export interface TransitionPurchaseOrderInput {
  organizationId: string;
  purchaseOrderId: string;
  to: PurchaseOrderStatus;
  reason?: string | null;
}

/** انتقال وضعیت سفارش خرید با بازگرداندن سند به‌روز (و همگام‌سازی آینه). */
export async function transitionPurchaseOrderUseCase(
  deps: TransitionPurchaseOrderDeps,
  input: TransitionPurchaseOrderInput,
): Promise<PurchaseOrder> {
  const order = await deps.purchaseOrderRepository.findById(input.organizationId, input.purchaseOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', input.purchaseOrderId);
  }
  if (order.status === input.to) {
    throw new InvalidStatusTransitionError('PurchaseOrder', order.status, input.to);
  }
  const updated = transitionPurchaseOrderStatus(order, input.to, {
    changedAt: deps.clock.now(),
    reason: input.reason ?? null,
  });
  const saved = await deps.purchaseOrderRepository.save(updated);
  if (deps.salesOrderRepository !== undefined) {
    const mirror = await deps.salesOrderRepository.findBySourcePurchaseOrderId(
      saved.supplierOrganizationId,
      saved.id,
    );
    if (mirror !== null && mirror.status !== saved.status) {
      const updatedMirror = transitionSalesOrderStatus(mirror, saved.status, {
        changedAt: deps.clock.now(),
        reason: input.reason ?? null,
      });
      await deps.salesOrderRepository.save(updatedMirror);
    }
  }
  return saved;
}
