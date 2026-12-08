/**
 * Financial Accounting context — use case «فهرست حساب‌های دفتری».
 */

import type { Account } from '../domain/chart-of-accounts.js';
import type { AccountRepository } from './ports.js';

/** وابستگی‌های use case فهرست حساب‌ها. */
export interface ListAccountsDeps {
  accountRepository: AccountRepository;
}

/** ورودی use case فهرست حساب‌ها. */
export interface ListAccountsInput {
  organizationId: string;
  includeInactive?: boolean;
}

/** فهرست حساب‌های یک سازمان (اختیاری شامل حساب‌های غیرفعال). */
export async function listAccounts(
  deps: ListAccountsDeps,
  input: ListAccountsInput,
): Promise<Account[]> {
  const accounts = await deps.accountRepository.listByOrganization(input.organizationId);
  if (input.includeInactive === true) {
    return accounts;
  }
  return accounts.filter((account) => account.isActive);
}
