/**
 * Gold Ledger — use case ساخت حساب فلز.
 */

import { createMetalAccount } from '../domain/metal-account.js';
import type { MetalAccount } from '../domain/metal-account.js';
import { DuplicateMetalAccountCodeError } from '../domain/errors.js';
import type { MetalAccountRepository, IdGenerator } from './ports.js';

/** وابستگی‌های use case ساخت حساب فلز. */
export interface CreateMetalAccountDeps {
  metalAccountRepository: MetalAccountRepository;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت حساب فلز. */
export interface CreateMetalAccountInput {
  organizationId: string;
  code: string;
  name: string;
  metal: 'gold' | 'silver' | 'platinum';
  fineness: number;
  isActive?: boolean;
}

/**
 * ساخت حساب فلز جدید.
 *
 * اعتبارسنجی‌ها:
 * - کد حساب باید در سازمان یکتا باشد (بررسی در repository).
 * - عیار باید integer بین 1 و 1000 باشد (بررسی در domain).
 */
export async function createMetalAccountUseCase(
  deps: CreateMetalAccountDeps,
  input: CreateMetalAccountInput,
): Promise<MetalAccount> {
  const existing = await deps.metalAccountRepository.findByCode(
    input.organizationId,
    input.code,
  );
  if (existing !== null) {
    throw new DuplicateMetalAccountCodeError(existing.code);
  }

  const account = createMetalAccount({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    name: input.name,
    metal: input.metal,
    fineness: input.fineness,
    isActive: input.isActive ?? true,
  });
  return deps.metalAccountRepository.create(account);
}
