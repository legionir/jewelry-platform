/**
 * Inventory — use case «دریافت یک لات».
 */

import type { Lot } from '../domain/lot.js';
import { LotNotFoundError } from '../domain/errors.js';
import type { LotRepository } from './ports.js';

/** وابستگی‌های use case دریافت لات. */
export interface GetLotDeps {
  lotRepository: LotRepository;
}

/** ورودی use case دریافت لات. */
export interface GetLotInput {
  organizationId: string;
  lotId: string;
}

/** دریافت لات در tenant جاری؛ در صورت نبود LotNotFoundError. */
export async function getLot(deps: GetLotDeps, input: GetLotInput): Promise<Lot> {
  const lot = await deps.lotRepository.findById(input.organizationId, input.lotId);
  if (lot === null) {
    throw new LotNotFoundError(input.lotId);
  }
  return lot;
}
