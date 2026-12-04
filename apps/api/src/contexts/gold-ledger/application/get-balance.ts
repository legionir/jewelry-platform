/**
 * Gold Ledger — use case محاسبه موجودی یک حساب فلز.
 */

import { MetalAccountNotFoundError } from '../domain/errors.js';
import { computeBalance } from '../domain/metal-account.js';
import type { MetalAccountRepository, MetalMovementRepository } from './ports.js';

/** وابستگی‌های use case محاسبه موجودی. */
export interface GetBalanceDeps {
  metalAccountRepository: MetalAccountRepository;
  metalMovementRepository: MetalMovementRepository;
}

/** ورودی use case محاسبه موجودی. */
export interface GetBalanceInput {
  organizationId: string;
  accountId: string;
}

/** موجودی حساب فلز: وزن خالص و معادل طلای خالص، محاسبه‌شده از دفتر. */
export interface MetalBalanceResult {
  accountId: string;
  weightG: string;
  fineGoldEquivalentG: string;
  movementCount: number;
}

/**
 * محاسبه موجودی از روی حرکات ذخیره‌شده.
 * اگر حساب در سازمان وجود نداشته باشد، MetalAccountNotFoundError پرتاب می‌شود.
 */
export async function getBalance(
  deps: GetBalanceDeps,
  input: GetBalanceInput,
): Promise<MetalBalanceResult> {
  const account = await deps.metalAccountRepository.findById(
    input.organizationId,
    input.accountId,
  );
  if (account === null) {
    throw new MetalAccountNotFoundError(input.accountId);
  }
  const movements = await deps.metalMovementRepository.listByAccount(
    input.organizationId,
    input.accountId,
  );
  const balance = computeBalance(movements);
  return {
    accountId: account.id,
    weightG: balance.weightG,
    fineGoldEquivalentG: balance.fineGoldEquivalentG,
    movementCount: balance.movementCount,
  };
}
