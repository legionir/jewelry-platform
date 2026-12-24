/**
 * Gold Ledger context — تست‌های پذیرش فاز ۶ (P6.6).
 *
 * مرجع: jewelry-platform-spec/GOLD_AND_ACCOUNTING.md بخش ۵ (Invariants).
 *
 * پوشش: معیار ۲ (حفظ fine-gold-equivalent)، معیار ۳ (idempotent movement)،
 * معیار ۵ (ممنوعیت موجودی منفی).
 *
 * معیارهای idempotency و ممنوعیت موجودی منفی به‌صورت اجرایی آزموده می‌شوند.
 */

import { describe, it, expect } from 'vitest';

import {
  InMemoryMetalAccountRepository,
  InMemoryMetalMovementRepository,
} from './infrastructure/in-memory.repositories.js';
import { postMovement } from './application/post-movement.js';
import { reverseMovement } from './application/reverse-movement.js';
import { getBalance } from './application/get-balance.js';
import { listMovements } from './application/list-movements.js';
import { createMetalAccount } from './domain/metal-account.js';
import { createMovement, createReversal } from './domain/movement.js';
import { computeFineGoldEquivalentG } from './domain/weight.js';
import {
  AlreadyReversedError,
  IdempotencyKeyConflictError,
  InvalidWeightError,
  NegativeMetalBalanceError,
} from './domain/errors.js';
import type { IdGenerator } from './application/ports.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';

function sequentialIds(): IdGenerator {
  let counter = 0;
  return { generate: () => 'id-' + String(++counter) };
}

async function seedAccount(code = 'gold-18k', fineness = 750) {
  const repo = new InMemoryMetalAccountRepository();
  const account = createMetalAccount({
    id: 'account-' + code,
    organizationId: ORG_A,
    code,
    name: 'حساب ' + code,
    metal: 'gold',
    fineness,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  await repo.create(account);
  return { account, repo };
}

async function seedTwoAccounts() {
  const repo = new InMemoryMetalAccountRepository();
  const source = createMetalAccount({
    id: 'acc-source',
    organizationId: ORG_A,
    code: 'gold-source',
    name: 'خزانه اصلی',
    metal: 'gold',
    fineness: 750,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  const target = createMetalAccount({
    id: 'acc-target',
    organizationId: ORG_A,
    code: 'gold-target',
    name: 'نزد استادکار',
    metal: 'gold',
    fineness: 750,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  await repo.create(source);
  await repo.create(target);
  return { repo, source, target };
}

describe('پذیرش فاز ۶ — معیار ۲: حفظ fine-gold-equivalent در جفت debit/credit', () => {
  it('فرمول مرجع: fineGoldEquivalentG = weightG × fineness / 1000', () => {
    expect(computeFineGoldEquivalentG('100', 750)).toBe('75');
    expect(computeFineGoldEquivalentG('10', 750)).toBe('7.5');
    expect(computeFineGoldEquivalentG('1', 999)).toBe('0.999');
    expect(computeFineGoldEquivalentG('0.000001', 1000)).toBe('0.000001');
  });

  it('حرکت debit و credit با وزن/عیار یکسان، fine معادل یکسان دارند', async () => {
    const { account, repo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    const debit = await postMovement(deps, {
      organizationId: ORG_A,
      accountId: account.id,
      direction: 'debit',
      weightG: '123.456789',
      fineness: 750,
      reason: 'purchase',
      referenceType: 'manual',
      postedBy: 'u1',
    });
    const credit = await postMovement(deps, {
      organizationId: ORG_A,
      accountId: account.id,
      direction: 'credit',
      weightG: '123.456789',
      fineness: 750,
      reason: 'sale',
      referenceType: 'manual',
      postedBy: 'u1',
    });
    expect(debit.fineGoldEquivalentG).toBe(credit.fineGoldEquivalentG);
    expect(debit.fineGoldEquivalentG).toBe('92.592592');
  });

  it('reversal وزن، عیار و fine معادل حرکت اصلی را دقیقاً حفظ می‌کند', () => {
    const original = createMovement({
      id: 'm1',
      organizationId: ORG_A,
      accountId: 'a',
      direction: 'debit',
      weightG: '55.555555',
      fineness: 750,
      reason: 'purchase',
      referenceType: 'manual',
      postedBy: 'u1',
    });
    const reversal = createReversal({ id: 'm2', original, alreadyReversed: false, postedBy: 'u2' });
    expect(reversal.weightG).toBe(original.weightG);
    expect(reversal.fineness).toBe(original.fineness);
    expect(reversal.fineGoldEquivalentG).toBe(original.fineGoldEquivalentG);
    expect(reversal.direction).toBe('credit');
  });

  it('جفت debit/credit با وزن برابر، موجودی صفر و fine صفر می‌دهد', async () => {
    const { account, repo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'debit', weightG: '200', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'credit', weightG: '200', fineness: 750, reason: 'sale', referenceType: 'manual', postedBy: 'u1' });
    const balance = await getBalance(
      { metalAccountRepository: repo, metalMovementRepository: movementRepo },
      { organizationId: ORG_A, accountId: account.id },
    );
    expect(balance.weightG).toBe('0');
    expect(balance.fineGoldEquivalentG).toBe('0');
  });
});

describe('پذیرش فاز ۶ — معیار ۲ (ادامه): انتقال بین دو حساب', () => {
  it('انتقال، fine-gold-equivalent را بین مبدأ و مقصد حفظ می‌کند', async () => {
    const { repo, source, target } = await seedTwoAccounts();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    await postMovement(deps, {
      organizationId: ORG_A,
      accountId: source.id,
      direction: 'debit',
      weightG: '100',
      fineness: 750,
      reason: 'opening',
      referenceType: 'manual',
      postedBy: 'u1',
    });
    const out = await postMovement(deps, {
      organizationId: ORG_A,
      accountId: source.id,
      direction: 'credit',
      weightG: '100',
      fineness: 750,
      reason: 'transfer_out',
      referenceType: 'transfer',
      postedBy: 'u1',
    });
    const into = await postMovement(deps, {
      organizationId: ORG_A,
      accountId: target.id,
      direction: 'debit',
      weightG: '100',
      fineness: 750,
      reason: 'transfer_in',
      referenceType: 'transfer',
      postedBy: 'u1',
    });
    expect(out.fineGoldEquivalentG).toBe('75');
    expect(into.fineGoldEquivalentG).toBe('75');
    expect(out.fineGoldEquivalentG).toBe(into.fineGoldEquivalentG);
  });

  it('وزن نامعتبر (منفی) با InvalidWeightError رد می‌شود', () => {
    expect(() =>
      createMovement({
        id: 'm-neg',
        organizationId: ORG_A,
        accountId: 'a',
        direction: 'debit',
        weightG: '-5',
        fineness: 750,
        reason: 'purchase',
        referenceType: 'manual',
        postedBy: 'u1',
      }),
    ).toThrow(InvalidWeightError);
  });
});

describe('پذیرش فاز ۶ — معیار ۳: idempotent movement با idempotencyKey', () => {
  it('reversal همان حرکت، idempotent است و ردیف تکراری نمی‌سازد', async () => {
    const { account, repo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    const movement = await postMovement(deps, {
      organizationId: ORG_A,
      accountId: account.id,
      direction: 'debit',
      weightG: '10',
      fineness: 750,
      reason: 'purchase',
      referenceType: 'manual',
      postedBy: 'u1',
    });
    const reverseDeps = { metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    await reverseMovement(reverseDeps, { organizationId: ORG_A, movementId: movement.id, postedBy: 'u2' });
    await expect(
      reverseMovement(reverseDeps, { organizationId: ORG_A, movementId: movement.id, postedBy: 'u3' }),
    ).rejects.toBeInstanceOf(AlreadyReversedError);
    const movements = await listMovements(
      { metalMovementRepository: movementRepo },
      { organizationId: ORG_A, accountId: account.id },
    );
    expect(movements).toHaveLength(2);
  });

  it('اجرای مجدد همان idempotencyKey ردیف تکراری نمی‌سازد', async () => {
    const { account, repo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    const input = {
      organizationId: ORG_A,
      accountId: account.id,
      direction: 'debit' as const,
      weightG: '10',
      fineness: 750,
      reason: 'purchase',
      referenceType: 'manual',
      postedBy: 'u1',
      idempotencyKey: 'key-1',
    };
    const first = await postMovement(deps, input);
    const second = await postMovement(deps, input);
    expect(second.id).toBe(first.id);
    const movements = await listMovements(
      { metalMovementRepository: movementRepo },
      { organizationId: ORG_A, accountId: account.id },
    );
    expect(movements).toHaveLength(1);
  });

  it('استفاده مجدد از کلید برای payload متفاوت تعارض می‌دهد', async () => {
    const { account, repo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    const input = {
      organizationId: ORG_A, accountId: account.id, direction: 'debit' as const,
      weightG: '10', fineness: 750, reason: 'purchase', referenceType: 'manual',
      postedBy: 'u1', idempotencyKey: 'key-conflict',
    };
    await postMovement(deps, input);
    await expect(postMovement(deps, { ...input, weightG: '11' }))
      .rejects.toBeInstanceOf(IdempotencyKeyConflictError);
  });
});

describe('پذیرش فاز ۶ — معیار ۵: ممنوعیت موجودی منفی', () => {
  it('حرکتی که موجودی را منفی می‌کند رد می‌شود و دفتر تغییر نمی‌کند', async () => {
    const { account, repo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = {
      metalAccountRepository: repo,
      metalMovementRepository: movementRepo,
      idGenerator: sequentialIds(),
    };
    await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'debit', weightG: '40', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    await expect(
      postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'credit', weightG: '100', fineness: 750, reason: 'sale', referenceType: 'manual', postedBy: 'u1' }),
    ).rejects.toBeInstanceOf(NegativeMetalBalanceError);
    const balance = await getBalance(
      { metalAccountRepository: repo, metalMovementRepository: movementRepo },
      { organizationId: ORG_A, accountId: account.id },
    );
    expect(balance.weightG).toBe('40');
    expect(balance.movementCount).toBe(1);
  });
});
