/**
 * Gold Ledger — use case فهرست حرکات یک حساب فلز.
 */

import type { MetalMovementRepository } from './ports.js';

/** وابستگی‌های use case فهرست حرکات. */
export interface ListMovementsDeps {
  metalMovementRepository: MetalMovementRepository;
}

/** ورودی use case فهرست حرکات. */
export interface ListMovementsInput {
  organizationId: string;
  accountId: string;
}

/** همه حرکات یک حساب، به ترتیب زمان ثبت (قدیمی‌ترین اول). */
export async function listMovements(
  deps: ListMovementsDeps,
  input: ListMovementsInput,
): Promise<import('../domain/movement.js').MetalMovement[]> {
  return deps.metalMovementRepository.listByAccount(input.organizationId, input.accountId);
}
