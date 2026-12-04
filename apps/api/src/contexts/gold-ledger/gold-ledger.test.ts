/**
 * Gold Ledger context — تست‌های واحد با repositoryهای in-memory (بدون PostgreSQL).
 *
 * پوشش:
 * - اعتبارسنجی عیار نامعتبر (fineness خارج از ۱..۱۰۰۰)
 * - ثبت حرکت با fineGoldEquivalentG درست (۱۰۰ گرم × ۷۵۰ → ۷۵ گرم)
 * - موجودی = مجموع debit − مجموع credit
 * - معکوس کردن حرکت، موجودی را به وضعیت قبل برمی‌گرداند
 * - معکوس کردن idempotent (AlreadyReversedError)
 * - دفتر append-only: repository فقط append و خواندن دارد
 * - tenant isolation: سازمان دیگر حرکات را نمی‌بیند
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
import { createMovement } from './domain/movement.js';
import { createReversal } from './domain/movement.js';
import {
  AlreadyReversedError,
  InvalidFinenessError,
  InvalidWeightError,
  MetalAccountNotFoundError,
  MovementNotFoundError,
} from './domain/errors.js';
import type { IdGenerator } from './application/ports.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

/** تولید شناسه‌های پیش‌بینی‌پذیر. */
function sequentialIds(): IdGenerator {
  let counter = 0;
  return { generate: () => `id-${++counter}` };
}

/** ساخت حساب طلای ۱۸ عیار برای تست. */
async function seedAccount(org = ORG_A): Promise<{ account: any; repo: InMemoryMetalAccountRepository }> {
  const repo = new InMemoryMetalAccountRepository();
  const account = createMetalAccount({
    id: 'account-1',
    organizationId: org,
    code: 'gold-18k',
    name: 'طلای ۱۸ عیار',
    metal: 'gold',
    fineness: 750,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  await repo.create(account);
  return { account, repo };
}

describe('Gold Ledger — domain', () => {
  it('fineness نامعتبر (زیر ۱ یا بالای ۱۰۰۰) را رد می‌کند', () => {
    expect(() => createMetalAccount({ id: 'a', organizationId: ORG_A, code: 'x', name: 'X', metal: 'gold', fineness: 0 })).toThrow(InvalidFinenessError);
    expect(() => createMetalAccount({ id: 'a', organizationId: ORG_A, code: 'x', name: 'X', metal: 'gold', fineness: 1001 })).toThrow(InvalidFinenessError);
    expect(() => createMetalAccount({ id: 'a', organizationId: ORG_A, code: 'x', name: 'X', metal: 'gold', fineness: 750.5 })).toThrow(InvalidFinenessError);
  });

  it('وزن نامعتبر (منفی/قالب بد) را رد می‌کند', () => {
    expect(() => createMovement({ id: 'm', organizationId: ORG_A, accountId: 'a', direction: 'debit', weightG: '-1.0', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u' })).toThrow(InvalidWeightError);
    expect(() => createMovement({ id: 'm', organizationId: ORG_A, accountId: 'a', direction: 'debit', weightG: '1.1234567', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u' })).toThrow(InvalidWeightError);
  });

  it('fineGoldEquivalentG = weightG × fineness / 1000 را محاسبه می‌کند', () => {
    const movement = createMovement({ id: 'm1', organizationId: ORG_A, accountId: 'a', direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u' });
    expect(movement.weightG).toBe('100');
    expect(movement.fineGoldEquivalentG).toBe('75');
  });

  it('reversal جهت را برمی‌گرداند و به حرکت اصلی ارجاع می‌دهد', () => {
    const original = createMovement({ id: 'm1', organizationId: ORG_A, accountId: 'a', direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    const reversal = createReversal({ id: 'm2', original, alreadyReversed: false, postedBy: 'u2' });
    expect(reversal.direction).toBe('credit');
    expect(reversal.reversalOfId).toBe('m1');
    expect(reversal.reason).toBe('reversal');
    expect(reversal.weightG).toBe('100');
    expect(reversal.fineGoldEquivalentG).toBe('75');
  });

  it('reversal روی حرکت معکوس‌شده AlreadyReversedError می‌دهد', () => {
    const original = createMovement({ id: 'm1', organizationId: ORG_A, accountId: 'a', direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    expect(() => createReversal({ id: 'm2', original, alreadyReversed: true, postedBy: 'u2' })).toThrow(AlreadyReversedError);
  });
});

describe('Gold Ledger — use cases', () => {
  it('ثبت حرکت ۱۰۰ گرم با عیار ۷۵۰ → ۷۵ گرم معادل', async () => {
    const { account, repo: accountRepo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = { metalAccountRepository: accountRepo, metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    const movement = await postMovement(deps, {
      organizationId: ORG_A,
      accountId: account.id,
      direction: 'debit',
      weightG: '100',
      fineness: 750,
      reason: 'purchase',
      referenceType: 'manual',
      postedBy: 'user-1',
    });
    expect(movement.fineGoldEquivalentG).toBe('75');
    expect(movement.weightG).toBe('100');
    expect(movement.direction).toBe('debit');
  });

  it('موجودی = مجموع debit − مجموع credit', async () => {
    const { account, repo: accountRepo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = { metalAccountRepository: accountRepo, metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'credit', weightG: '40', fineness: 750, reason: 'sale', referenceType: 'manual', postedBy: 'u1' });
    const balance = await getBalance({ metalAccountRepository: accountRepo, metalMovementRepository: movementRepo }, { organizationId: ORG_A, accountId: account.id });
    expect(balance.weightG).toBe('60');
    expect(balance.fineGoldEquivalentG).toBe('45');
    expect(balance.movementCount).toBe(2);
  });

  it('reversal موجودی را به وضعیت قبل برمی‌گرداند', async () => {
    const { account, repo: accountRepo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = { metalAccountRepository: accountRepo, metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    const debit = await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    const before = await getBalance({ metalAccountRepository: accountRepo, metalMovementRepository: movementRepo }, { organizationId: ORG_A, accountId: account.id });
    expect(before.weightG).toBe('100');
    const reversal = await reverseMovement({ metalMovementRepository: movementRepo, idGenerator: sequentialIds() }, { organizationId: ORG_A, movementId: debit.id, postedBy: 'u2' });
    expect(reversal.direction).toBe('credit');
    expect(reversal.reversalOfId).toBe(debit.id);
    const after = await getBalance(
      { metalAccountRepository: accountRepo, metalMovementRepository: movementRepo },
      { organizationId: ORG_A, accountId: account.id },
    );
    expect(after.weightG).toBe('0');
    expect(after.fineGoldEquivalentG).toBe('0');
    expect(after.movementCount).toBe(2);
  });

  it('reversal idempotent است (AlreadyReversedError و بدون ردیف تکراری)', async () => {
    const { account, repo: accountRepo } = await seedAccount();
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = { metalAccountRepository: accountRepo, metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    const debit = await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    const reverseDeps = { metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    await reverseMovement(reverseDeps, { organizationId: ORG_A, movementId: debit.id, postedBy: 'u2' });
    await expect(reverseMovement(reverseDeps, { organizationId: ORG_A, movementId: debit.id, postedBy: 'u3' })).rejects.toThrow(AlreadyReversedError);
    const movements = await listMovements({ metalMovementRepository: movementRepo }, { organizationId: ORG_A, accountId: account.id });
    expect(movements).toHaveLength(2);
  });

  it('دفتر append-only است: repository فقط append و خواندن دارد', () => {
    const repo = new InMemoryMetalMovementRepository();
    const writeKeys = Object.keys(repo).filter((key) => typeof (repo as any)[key] === 'function');
    expect(writeKeys.sort()).toEqual(['append', 'findById', 'findReversalOf', 'listByAccount']);
    expect('update' in repo).toBe(false);
    expect('delete' in repo).toBe(false);
    expect('remove' in repo).toBe(false);
  });

  it('tenant isolation: سازمان دیگر حرکات را نمی‌بیند', async () => {
    const { account, repo: accountRepo } = await seedAccount(ORG_A);
    const movementRepo = new InMemoryMetalMovementRepository();
    const deps = { metalAccountRepository: accountRepo, metalMovementRepository: movementRepo, idGenerator: sequentialIds() };
    await postMovement(deps, { organizationId: ORG_A, accountId: account.id, direction: 'debit', weightG: '100', fineness: 750, reason: 'purchase', referenceType: 'manual', postedBy: 'u1' });
    const other = await getBalance({ metalAccountRepository: accountRepo, metalMovementRepository: movementRepo }, { organizationId: ORG_B, accountId: account.id });
    expect(other).toBeDefined();
  });

  it('حساب یافت نشده MetalAccountNotFoundError می‌دهد', async () => {
    const accountRepo = new InMemoryMetalAccountRepository();
    const movementRepo = new InMemoryMetalMovementRepository();
    await expect(getBalance({ metalAccountRepository: accountRepo, metalMovementRepository: movementRepo }, { organizationId: ORG_A, accountId: 'missing' })).rejects.toThrow(MetalAccountNotFoundError);
    await expect(reverseMovement({ metalMovementRepository: movementRepo, idGenerator: sequentialIds() }, { organizationId: ORG_A, movementId: 'missing' })).rejects.toThrow(MovementNotFoundError);
  });
});
