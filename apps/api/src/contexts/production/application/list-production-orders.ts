/**
 * Production — use case «فهرست دستورهای تولید».
 */

import type { ProductionOrder, ProductionOrderStatus } from '../domain/production-order.js';
import type { ProductionOrderRepository } from './ports.js';

/** وابستگی‌های use case فهرست دستورهای تولید. */
export interface ListProductionOrdersDeps {
  productionOrderRepository: ProductionOrderRepository;
}

/** ورودی use case فهرست دستورهای تولید. */
export interface ListProductionOrdersInput {
  organizationId: string;
  status?: ProductionOrderStatus;
  productId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست دستورهای تولید سازمان جاری با فیلتر اختیاری. */
export async function listProductionOrders(
  deps: ListProductionOrdersDeps,
  input: ListProductionOrdersInput,
): Promise<{ items: ProductionOrder[]; total: number }> {
  return deps.productionOrderRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.productId === undefined ? {} : { productId: input.productId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
