/**
 * Inventory — use case «معکوس‌کردن یک حرکت موجودی».
 *
 * معکوس‌کردن یک movement یک movement جدید با جهت مخالف و دلیل reversal
 * ثبت می‌کند (append-only). یک movement فقط یک‌بار معکوس می‌شود؛ دومین
 * تلاش AlreadyReversedError می throws. movement معکوس خودش قابل معکوس‌کردن نیست.
 */

import { createReversal, type StockMovement } from '../domain/stock-movement.js';
import { InventoryError } from '../domain/errors.js';
import type { Clock, IdGenerator, StockMovementRepository } from './ports.js';

/** وابستگی‌های use case معکوس‌کردن حرکت. */
export interface ReverseStockMovementDeps {
  stockMovementRepository: StockMovementRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case معکوس‌کردن حرکت. */
export interface ReverseStockMovementInput {
  organizationId: string;
  movementId: string;
  postedBy: string;
}

/** معکوس‌کردن یک حرکت موجودی در tenant جاری. */
export async function reverseStockMovement(
  deps: ReverseStockMovementDeps,
  input: ReverseStockMovementInput,
): Promise<StockMovement> {
  const original = await deps.stockMovementRepository.findById(
    input.organizationId,
    input.movementId,
  );
  if (original === null) {
    throw new InventoryError(
      'STOCK_MOVEMENT_NOT_FOUND',
      `حرکت موجودی یافت نشد: ${input.movementId}`,
      404,
    );
  }

  const reversals = await deps.stockMovementRepository.listReversalsOf(
    input.organizationId,
    original.id,
  );
  const reversal = createReversal(
    {
      id: deps.idGenerator.generate(),
      organizationId: input.organizationId,
      original,
      postedAt: deps.clock.now(),
      postedBy: input.postedBy,
    },
    reversals,
  );
  return deps.stockMovementRepository.append(reversal);
}
