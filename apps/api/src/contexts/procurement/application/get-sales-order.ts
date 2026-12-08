/**
 * Procurement — use case «دریافت یک سفارش فروش» در scope سازمان فروشنده.
 */

import type { SalesOrder } from '../domain/sales-order.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case دریافت سفارش فروش. */
export interface GetSalesOrderDeps {
  salesOrderRepository: SalesOrderRepository;
}

/** ورودی use case دریافت سفارش فروش. */
export interface GetSalesOrderInput {
  organizationId: string;
  salesOrderId: string;
}

/** دریافت سفارش فروش یا not found. */
export async function getSalesOrder(
  deps: GetSalesOrderDeps,
  input: GetSalesOrderInput,
): Promise<SalesOrder> {
  const order = await deps.salesOrderRepository.findById(input.organizationId, input.salesOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('SalesOrder', input.salesOrderId);
  }
  return order;
}