/**
 * Procurement — use case «ثبت سفارش خرید» (draft → submitted).
 *
 * اسناد دوطرفه: در صورت ثبت، آینهٔ سند (SalesOrder) در دفتر فروشنده نیز
 * به وضعیت submitted منتقل می‌شود تا status مشترک بدون افشای حساب‌های داخلی
 * طرفین حفظ شود.
 */

import { transitionPurchaseOrderStatus, type PurchaseOrder } from '../domain/purchase-order.js';
import { transitionSalesOrderStatus } from '../domain/sales-order.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, PurchaseOrderRepository, SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case ثبت سفارش خرید. */
export interface SubmitPurchaseOrderDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
  salesOrderRepository?: SalesOrderRepository;
  clock: Clock;
}

/** ورودی use case ثبت سفارش خرید. */
export interface SubmitPurchaseOrderInput {
  organizationId: string;
  purchaseOrderId: string;
}

/** ثبت سفارش خرید (و همگام‌سازی آینه در دفتر فروشنده). */
export async function submitPurchaseOrderUseCase(
  deps: SubmitPurchaseOrderDeps,
  input: SubmitPurchaseOrderInput,
): Promise<PurchaseOrder> {
  const order = await deps.purchaseOrderRepository.findById(input.organizationId, input.purchaseOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', input.purchaseOrderId);
  }
  const updated = transitionPurchaseOrderStatus(order, 'submitted', { changedAt: deps.clock.now() });
  const saved = await deps.purchaseOrderRepository.save(updated);
  if (deps.salesOrderRepository !== undefined) {
    const mirror = await deps.salesOrderRepository.findBySourcePurchaseOrderId(
      saved.supplierOrganizationId,
      saved.id,
    );
    if (mirror !== null && mirror.status !== 'submitted') {
      const updatedMirror = transitionSalesOrderStatus(mirror, 'submitted', {
        changedAt: deps.clock.now(),
      });
      await deps.salesOrderRepository.save(updatedMirror);
    }
  }
  return saved;
}
