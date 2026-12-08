/**
 * Procurement — use case «فهرست سفارش‌های خرید» در scope سازمان.
 */

import type { PurchaseOrder, PurchaseOrderStatus } from '../domain/purchase-order.js';
import type { PurchaseOrderRepository } from './ports.js';

/** وابستگی‌های use case فهرست سفارش‌های خرید. */
export interface ListPurchaseOrdersDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
}

/** ورودی use case فهرست سفارش‌های خرید. */
export interface ListPurchaseOrdersInput {
  organizationId: string;
  status?: PurchaseOrderStatus;
  supplierOrganizationId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست سفارش‌های خرید سازمان جاری. */
export async function listPurchaseOrders(
  deps: ListPurchaseOrdersDeps,
  input: ListPurchaseOrdersInput,
): Promise<{ items: PurchaseOrder[]; total: number }> {
  return deps.purchaseOrderRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.supplierOrganizationId === undefined ? {} : { supplierOrganizationId: input.supplierOrganizationId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
