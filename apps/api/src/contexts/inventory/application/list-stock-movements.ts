/**
 * Inventory — use case «فهرست حرکات یک لات».
 */

import type { StockMovement } from '../domain/stock-movement.js';
import type { StockMovementRepository } from './ports.js';

/** وابستگی‌های use case فهرست حرکات. */
export interface ListStockMovementsDeps {
  stockMovementRepository: StockMovementRepository;
}

/** ورودی use case فهرست حرکات. */
export interface ListStockMovementsInput {
  organizationId: string;
  lotId: string;
}

/** فهرست حرکات یک لات (قدیمی‌ترین اول). */
export async function listStockMovements(
  deps: ListStockMovementsDeps,
  input: ListStockMovementsInput,
): Promise<StockMovement[]> {
  return deps.stockMovementRepository.listByLot(input.organizationId, input.lotId);
}
