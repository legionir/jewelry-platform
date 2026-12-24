/**
 * Gold Ledger — use case ثبت یک حرکت فلز (append-only).
 */

import { MetalAccountNotFoundError } from '../domain/errors.js';
import { createMovement } from '../domain/movement.js';
import type { MetalMovement } from '../domain/movement.js';
import type {
  MetalAccountRepository,
  MetalMovementRepository,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case ثبت حرکت. */
export interface PostMovementDeps {
  metalAccountRepository: MetalAccountRepository;
  metalMovementRepository: MetalMovementRepository;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت حرکت. */
export interface PostMovementInput {
  organizationId: string;
  accountId: string;
  direction: 'debit' | 'credit';
  weightG: string;
  fineness: number;
  reason: string;
  referenceType: string;
  referenceId?: string | null;
  postedBy?: string;
  idempotencyKey?: string;
}

/**
 * ثبت یک حرکت جدید در دفتر.
 *
 * - حساب باید در همان tenant وجود داشته باشد (بررسی tenant-scoped).
 * - fineGoldEquivalentG در لایه domain محاسبه و ذخیره می‌شود.
 * - هیچ ردیف موجود تغییر نمی‌دهد؛ فقط یک ردیف جدید append می‌شود.
 */
export async function postMovement(
  deps: PostMovementDeps,
  input: PostMovementInput,
): Promise<MetalMovement> {
  const account = await deps.metalAccountRepository.findById(
    input.organizationId,
    input.accountId,
  );
  if (account === null) {
    throw new MetalAccountNotFoundError(input.accountId);
  }

  const movement = createMovement({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    accountId: input.accountId,
    direction: input.direction,
    weightG: input.weightG,
    fineness: input.fineness,
    reason: input.reason as never,
    referenceType: input.referenceType as never,
    referenceId: input.referenceId ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    postedBy: input.postedBy ?? 'system',
  });
  return deps.metalMovementRepository.append(movement);
}
