/**
 * Gold Ledger — use case خواندن حساب فلز همراه با موجودی محاسبه‌شده.
 */

import { MetalAccountNotFoundError } from '../domain/errors.js';
import { computeBalance } from '../domain/metal-account.js';
import type { MetalAccount } from '../domain/metal-account.js';
import type { MetalAccountRepository, MetalMovementRepository } from './ports.js';

/** وابستگی‌های use case خواندن حساب فلز. */
export interface GetMetalAccountDeps {
  metalAccountRepository: MetalAccountRepository;
  metalMovementRepository: MetalMovementRepository;
}

/** ورودی use case خواندن حساب فلز. */
export interface GetMetalAccountInput {
  organizationId: string;
  accountId: string;
}

/** خروجی: حساب فلز + موجودی محاسبه‌شده از دفتر حرکات. */
export interface MetalAccountWithBalance {
  account: MetalAccount;
  balance: {
    weightG: string;
    fineGoldEquivalentG: string;
    movementCount: number;
  };
}

/**
 * خواندن حساب فلز و محاسبه موجودی از روی حرکات ذخیره‌شده.
 * موجودی هرگز از فیلد ذخیره‌شده خوانده نمی‌شود.
 */
export async function getMetalAccount(
  deps: GetMetalAccountDeps,
  input: GetMetalAccountInput,
): Promise<MetalAccountWithBalance> {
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
  return { account, balance: computeBalance(movements) };
}
