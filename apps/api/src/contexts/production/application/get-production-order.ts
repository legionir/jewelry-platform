/**
 * Production — use case «دریافت یک دستور تولید».
 */

import type { ProductionOrder } from '../domain/production-order.js';
import { ProductionOrderNotFoundError } from '../domain/errors.js';
import type { ProductionOrderRepository } from './ports.js';

/** وابستگی‌های use case دریافت دستور تولید. */
export interface GetProductionOrderDeps {
  productionOrderRepository: ProductionOrderRepository;
}

/** ورودی use case دریافت دستور تولید. */
export interface GetProductionOrderInput {
  organizationId: string;
  productionOrderId: string;
}

/** دریافت دستور تولید یا خطای not found. */
export async function getProductionOrder(
  deps: GetProductionOrderDeps,
  input: GetProductionOrderInput,
): Promise<ProductionOrder> {
  const order = await deps.productionOrderRepository.findById(
    input.organizationId,
    input.productionOrderId,
  );
  if (order === null) {
    throw new ProductionOrderNotFoundError(input.productionOrderId);
  }
  return order;
}
