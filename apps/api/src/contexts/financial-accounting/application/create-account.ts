/**
 * Financial Accounting context — use case «ایجاد حساب دفتری».
 */

import { createAccount } from '../domain/chart-of-accounts.js';
import { AccountNotFoundError, DuplicateAccountCodeError } from '../domain/errors.js';
import type { Account } from '../domain/chart-of-accounts.js';
import type { AccountRepository } from './ports.js';

/** وابستگی‌های use case ایجاد حساب. */
export interface CreateAccountDeps {
  accountRepository: AccountRepository;
}

/** ورودی use case ایجاد حساب. */
export interface CreateAccountInput {
  organizationId: string;
  code: string;
  name: string;
  type: string;
  parentAccountId?: string | null;
  isActive?: boolean;
}

/** ایجاد حساب دفتری در نمودار حساب‌های یک سازمان. */
export async function createAccountUseCase(
  deps: CreateAccountDeps,
  input: CreateAccountInput,
): Promise<Account> {
  const existing = await deps.accountRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateAccountCodeError(existing.code);
  }
  const account = createAccount({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    code: input.code,
    name: input.name,
    type: input.type as never,
    ...(input.parentAccountId !== undefined ? { parentAccountId: input.parentAccountId } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });
  await deps.accountRepository.create(account);
  return account;
}

/** یافتن حساب دفتری بر اساس شناسه. */
export async function getAccount(
  deps: CreateAccountDeps,
  input: { organizationId: string; accountId: string },
): Promise<Account> {
  const account = await deps.accountRepository.findById(input.organizationId, input.accountId);
  if (account === null) {
    throw new AccountNotFoundError(input.accountId);
  }
  return account;
}
