/**
 * Procurement — use case «انتقال وضعیت سفارش فروش» در دفتر فروشنده.
 *
 * فروشنده نیز سند مستقل خود را دارد و می‌تواند آن را پذیرش/رد/پیشرفت/بستن
 * کند. هر تغییر روی آینهٔ سند در دفتر خریدار (PurchaseOrder) هم اعمال می‌شود
 * تا وضعیت مشترک طرفین همگام بماند — بدون افشای حساب‌های داخلی.
 */

import { transitionSalesOrderStatus, type SalesOrder, type SalesOrderStatus } from '../domain/sales-order.js';
import { transitionPurchaseOrderStatus } from '../domain/purchase-order.js';
import { DocumentNotFoundError, InvalidStatusTransitionError } from '../domain/errors.js';
import type { Clock, PurchaseOrderRepository, SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case انتقال وضعیت سفارش فروش. */
export interface TransitionSalesOrderDeps {
  salesOrderRepository: SalesOrderRepository;
  purchaseOrderRepository?: PurchaseOrderRepository;
  clock: Clock;
}

/** ورودی use case انتقال وضعیت سفارش فروش. */
export interface TransitionSalesOrderInput {
  organizationId: string;
  salesOrderId: string;
  to: SalesOrderStatus;
  reason?: string | null;
}

/** انتقال وضعیت سفارش فروش با بازگرداندن سند به‌روز (و همگام‌سازی آینه خریدار). */
export async function transitionSalesOrderUseCase(
  deps: TransitionSalesOrderDeps,
  input: TransitionSalesOrderInput,
): Promise<SalesOrder> {
  const order = await deps.salesOrderRepository.findById(input.organizationId, input.salesOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('SalesOrder', input.salesOrderId);
  }
  if (order.status === input.to) {
    throw new InvalidStatusTransitionError('SalesOrder', order.status, input.to);
  }
  const updated = transitionSalesOrderStatus(order, input.to, {
    changedAt: deps.clock.now(),
    reason: input.reason ?? null,
  });
  const saved = await deps.salesOrderRepository.save(updated);

  if (deps.purchaseOrderRepository !== undefined) {
    const mirror = await deps.purchaseOrderRepository.findById(saved.buyerOrganizationId, saved.sourcePurchaseOrderId);
    if (mirror !== null && mirror.status !== saved.status) {
      const updatedMirror = transitionPurchaseOrderStatus(mirror, saved.status, {
        changedAt: deps.clock.now(),
        reason: input.reason ?? null,
      });
      await deps.purchaseOrderRepository.save(updatedMirror);
    }
  }
  return saved;
}