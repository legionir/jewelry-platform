/**
 * Procurement — use case «دریافت یک سفارش خرید» در scope سازمان.
 */

import type { PurchaseOrder } from '../domain/purchase-order.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { PurchaseOrderRepository } from './ports.js';

/** وابستگی‌های use case دریافت سفارش خرید. */
export interface GetPurchaseOrderDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
}

/** ورودی use case دریافت سفارش خرید. */
export interface GetPurchaseOrderInput {
  organizationId: string;
  purchaseOrderId: string;
}

/** دریافت سفارش خرید یا not found. */
export async function getPurchaseOrder(
  deps: GetPurchaseOrderDeps,
  input: GetPurchaseOrderInput,
): Promise<PurchaseOrder> {
  const order = await deps.purchaseOrderRepository.findById(input.organizationId, input.purchaseOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', input.purchaseOrderId);
  }
  return order;
}
