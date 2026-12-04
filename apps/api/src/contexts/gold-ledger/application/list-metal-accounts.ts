/**
 * Gold Ledger — use case فهرست حساب‌های فلز یک سازمان.
 */

import type { MetalAccount } from '../domain/metal-account.js';
import type { MetalAccountRepository } from './ports.js';

/** وابستگی‌های use case فهرست حساب‌های فلز. */
export interface ListMetalAccountsDeps {
  metalAccountRepository: MetalAccountRepository;
}

/** ورودی use case فهرست حساب‌های فلز. */
export interface ListMetalAccountsInput {
  organizationId: string;
}

/** فهرست حساب‌های فلز سازمان (فقط همان tenant). */
export async function listMetalAccounts(
  deps: ListMetalAccountsDeps,
  input: ListMetalAccountsInput,
): Promise<MetalAccount[]> {
  return deps.metalAccountRepository.listByOrganization(input.organizationId);
}
