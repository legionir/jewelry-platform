/**
 * Procurement — use case «فهرست سفارش‌های فروش» در scope سازمان فروشنده.
 */

import type { SalesOrder, SalesOrderStatus } from '../domain/sales-order.js';
import type { SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case فهرست سفارش‌های فروش. */
export interface ListSalesOrdersDeps {
  salesOrderRepository: SalesOrderRepository;
}

/** ورودی use case فهرست سفارش‌های فروش. */
export interface ListSalesOrdersInput {
  organizationId: string;
  status?: SalesOrderStatus;
  buyerOrganizationId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست سفارش‌های فروش سازمان جاری. */
export async function listSalesOrders(
  deps: ListSalesOrdersDeps,
  input: ListSalesOrdersInput,
): Promise<{ items: SalesOrder[]; total: number }> {
  return deps.salesOrderRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.buyerOrganizationId === undefined ? {} : { buyerOrganizationId: input.buyerOrganizationId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}