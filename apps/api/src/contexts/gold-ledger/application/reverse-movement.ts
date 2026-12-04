/**
 * Gold Ledger — use case معکوس کردن یک حرکت (append-only reversal).
 */

import { AlreadyReversedError, MovementNotFoundError } from '../domain/errors.js';
import { createReversal } from '../domain/movement.js';
import type { MetalMovement } from '../domain/movement.js';
import type { MetalMovementRepository, IdGenerator } from './ports.js';

/** وابستگی‌های use case معکوس کردن حرکت. */
export interface ReverseMovementDeps {
  metalMovementRepository: MetalMovementRepository;
  idGenerator: IdGenerator;
}

/** ورودی use case معکوس کردن حرکت. */
export interface ReverseMovementInput {
  organizationId: string;
  movementId: string;
  postedBy?: string;
}

/**
 * ثبت یک حرکت معکوس برای یک حرکت اصلی.
 *
 * - حرکت اصلی باید در همان tenant وجود داشته باشد.
 * - اگر برای این حرکت قبلاً reversal ثبت شده باشد، AlreadyReversedError
 *   (idempotent: هیچ ردیف تکراری ساخته نمی‌شود).
 * - حرکت معکوس خودش قابل معکوس شدن نیست.
 */
export async function reverseMovement(
  deps: ReverseMovementDeps,
  input: ReverseMovementInput,
): Promise<MetalMovement> {
  const original = await deps.metalMovementRepository.findById(
    input.organizationId,
    input.movementId,
  );
  if (original === null) {
    throw new MovementNotFoundError(input.movementId);
  }
  if (original.reversalOfId !== null) {
    throw new AlreadyReversedError(original.id);
  }
  const existing = await deps.metalMovementRepository.findReversalOf(
    input.organizationId,
    original.id,
  );
  if (existing !== null) {
    throw new AlreadyReversedError(original.id);
  }

  const reversal = createReversal({
    id: deps.idGenerator.generate(),
    original,
    alreadyReversed: false,
    postedBy: input.postedBy ?? 'system',
  });
  return deps.metalMovementRepository.append(reversal);
}
