import { describe, expect, it } from 'vitest';
import { postSettlementUseCase } from './post-settlement.js';
import { getSettlementStatement } from './settlement-statement.js';
import { InMemoryAtomicPostingExecutor, type InMemoryAtomicPostingTarget } from '../../shared/infrastructure/atomic-posting.js';
import {
  InMemoryAccountRepository,
  InMemoryJournalEntryRepository,
  InMemoryPartyLedgerRepository,
} from '../infrastructure/in-memory.repositories.js';
import { createDefaultAccounts } from '../domain/chart-of-accounts.js';
import { buildSettlementStatement } from '../domain/settlement.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { PartyLedgerEntry } from '../domain/party-subledger.js';
import type { Settlement } from '../domain/settlement.js';

const ORG = '11111111-1111-4111-8111-111111111111';
const PARTY = '22222222-2222-4222-8222-222222222222';
const GOLD_ACCOUNT = '33333333-3333-4333-8333-333333333333';

interface Harness {
  deps: Parameters<typeof postSettlementUseCase>[0];
  journalRepository: InMemoryJournalEntryRepository;
  partyRepository: InMemoryPartyLedgerRepository;
  movements: Array<{ id: string; accountId: string; direction: string }>;
  outbox: Array<{ topic: string; id: string }>;
  settlements: Settlement[];
}

async function harness(): Promise<Harness> {
  const accountRepository = new InMemoryAccountRepository();
  const journalRepository = new InMemoryJournalEntryRepository();
  const partyRepository = new InMemoryPartyLedgerRepository();
  const accountIds: string[] = [];
  let counter = 0;
  let tick = 0;
  for (const definition of createDefaultAccounts({ organizationId: ORG, idGenerator: { generate: () => `acc-${++counter}` } })) {
    await accountRepository.create(definition);
    accountIds.push(definition.id);
  }
  const movements: Array<{ id: string; accountId: string; direction: string }> = [];
  const outbox: Array<{ topic: string; id: string }> = [];
  const settlements: Settlement[] = [];
  const journalById = new Map<string, JournalEntry>();
  const target: InMemoryAtomicPostingTarget = {
    async insertJournalEntry(entry) {
      journalById.set(entry.id, entry);
      await journalRepository.create(entry);
    },
    async insertPartyLedgerEntry(entry: PartyLedgerEntry) {
      await partyRepository.create(entry);
    },
    async appendMetalMovement(movement) {
      movements.push({ id: movement.id, accountId: movement.accountId, direction: movement.direction });
    },
    async appendStockMovement() {},
    async insertSettlement(settlement) {
      settlements.push(settlement);
    },
    async enqueueOutbox(message) {
      outbox.push({ topic: message.topic, id: message.id });
    },
  };
  const clock = { now: () => new Date(`2026-03-0${Math.min(9, 1 + tick++)}T10:00:00.000Z`) };
  const ids = { generate: (() => { let n = 0; return () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`; })() };

  const deps: Harness['deps'] = {
    atomicPosting: new InMemoryAtomicPostingExecutor(target),
    accountRepository,
    clock,
    idGenerator: ids,
  };
  return { deps, journalRepository, partyRepository, movements, outbox, settlements };
}

describe('postSettlementUseCase — تسویهٔ اتمیک با idempotency', () => {
  it('تسویهٔ بانکی: سند posted متوازن، زیرمجموعهٔ طرف‌حساب، تسویه‌نامه و outbox را ثبت می‌کند', async () => {
    const h = await harness();
    const result = await postSettlementUseCase(h.deps, {
      organizationId: ORG,
      number: 'ST-100',
      partyId: PARTY,
      method: 'bank',
      amountRial: '1500000',
      postedBy: 'acc-1',
    });

    expect(result.replayed).toBe(false);
    expect(result.settlement.method).toBe('bank');
    expect(result.settlement.amountRial).toBe('1500000');
    expect(result.metalMovementId).toBeNull();

    const entry = await h.journalRepository.findById(ORG, result.journalEntryId);
    expect(entry).not.toBeNull();
    expect(entry?.status).toBe('posted');
    expect(entry?.number).toBe('S-ST-100');
    expect(entry?.lines.map((line) => line.direction)).toEqual(['debit', 'credit']);
    const debit = entry?.lines.find((line) => line.direction === 'debit');
    const credit = entry?.lines.find((line) => line.direction === 'credit');
    expect(debit?.accountId).toBe('acc-2'); // 1100 بانک
    expect(credit?.accountId).toBe('acc-3'); // 1200 دریافتنی
    expect(credit?.partyId).toBe(PARTY);

    const ledger = await h.partyRepository.listByParty(ORG, PARTY);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.direction).toBe('credit');
    expect(ledger[0]?.journalEntryId).toBe(result.journalEntryId);

    expect(h.outbox).toHaveLength(1);
    expect(h.outbox[0]?.topic).toBe('settlement.posted');
    expect(h.settlements).toHaveLength(1);
  });

  it('تکرار همان کلید idempotency نتیجهٔ قبلی را برمی‌گرداند و سند دوم نمی‌سازد', async () => {
    const h = await harness();
    const input = {
      organizationId: ORG,
      number: 'ST-101',
      partyId: PARTY,
      method: 'cash' as const,
      amountRial: '200000',
      postedBy: 'acc-1',
    };
    const first = await postSettlementUseCase(h.deps, input);
    const second = await postSettlementUseCase(h.deps, input);
    expect(second.replayed).toBe(true);
    expect(second.journalEntryId).toBe(first.journalEntryId);
    expect(second.settlement.id).toBe(first.settlement.id);
    expect((await h.journalRepository.listByOrganization(ORG)).length).toBe(1);
    expect(h.settlements.length).toBe(1);
    expect(h.outbox.length).toBe(1);
  });

  it('تسویه با طلا حرکت ورود فلز (credit) روی حساب داده‌شده ثبت می‌کند', async () => {
    const h = await harness();
    const result = await postSettlementUseCase(h.deps, {
      organizationId: ORG,
      number: 'ST-102',
      partyId: PARTY,
      method: 'gold',
      amountRial: '900000000',
      postedBy: 'acc-1',
      debitAccountId: 'acc-1',
      goldAccountId: GOLD_ACCOUNT,
      goldWeightG: '12.500000',
      goldFineness: 750,
    });
    expect(result.metalMovementId).not.toBeNull();
    expect(h.movements).toHaveLength(1);
    expect(h.movements[0]?.direction).toBe('credit');
    expect(h.movements[0]?.accountId).toBe(GOLD_ACCOUNT);
    expect(result.settlement.metalMovementId).toBe(result.metalMovementId);
  });

  it('خطای وسط تراکنش (ساخت حرکت طلا با عیار نامعتبر) هیچ سند/تسویه/پیامی باقی نمی‌گذارد', async () => {
    const h = await harness();
    await expect(
      postSettlementUseCase(h.deps, {
        organizationId: ORG,
        number: 'ST-103',
        partyId: PARTY,
        method: 'gold',
        amountRial: '5000000',
        postedBy: 'acc-1',
        debitAccountId: 'acc-1',
        goldAccountId: GOLD_ACCOUNT,
        goldWeightG: '1.000000',
        goldFineness: 1500,
      }),
    ).rejects.toThrow();
    expect((await h.journalRepository.listByOrganization(ORG)).length).toBe(0);
    expect((await h.partyRepository.listByParty(ORG, PARTY)).length).toBe(0);
    expect(h.movements.length).toBe(0);
    expect(h.settlements.length).toBe(0);
    expect(h.outbox.length).toBe(0);
  });

  it('بعد از خطا، همان شماره با ورودی درست موفق می‌شود (کلید در وضعیت نیمه‌کاره نمانده)', async () => {
    const h = await harness();
    await expect(
      postSettlementUseCase(h.deps, {
        organizationId: ORG,
        number: 'ST-104',
        partyId: PARTY,
        method: 'cash',
        amountRial: '0',
        postedBy: 'acc-1',
      }),
    ).rejects.toThrow();
    const ok = await postSettlementUseCase(h.deps, {
      organizationId: ORG,
      number: 'ST-104',
      partyId: PARTY,
      method: 'cash',
      amountRial: '1000',
      postedBy: 'acc-1',
    });
    expect(ok.replayed).toBe(false);
    expect((await h.journalRepository.listByOrganization(ORG)).length).toBe(1);
  });

  it('تسویهٔ نقدی حساب صندوق (1000) را بدهکار می‌کند', async () => {
    const h = await harness();
    const result = await postSettlementUseCase(h.deps, {
      organizationId: ORG,
      number: 'ST-105',
      partyId: PARTY,
      method: 'cash',
      amountRial: '5000',
      postedBy: 'acc-1',
    });
    const entry = await h.journalRepository.findById(ORG, result.journalEntryId);
    expect(entry?.lines[0]?.accountId).toBe('acc-1');
  });

  it('خطای دامنه‌ای (مبلغ صفر) بدون نوشتن چیزی رد می‌شود', async () => {
    const h = await harness();
    await expect(
      postSettlementUseCase(h.deps, {
        organizationId: ORG,
        number: 'ST-106',
        partyId: PARTY,
        method: 'bank',
        amountRial: '0',
        postedBy: 'acc-1',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_SETTLEMENT_AMOUNT' });
    expect(h.settlements.length).toBe(0);
  });
});

describe('settlement statement — صورت‌حساب تسویهٔ فقط‌خواندنی', () => {
  it('ورودی‌های قبل از بازه را در ماندهٔ آغاز و بعد از بازه را نادیده می‌گیرد', () => {
    const entry = (id: string, direction: 'debit' | 'credit', amountRial: string, postedAt: string): PartyLedgerEntry => ({
      id, organizationId: ORG, partyId: PARTY, journalEntryId: `j-${id}`, direction, amountRial, description: id, postedAt,
    });
    const entries: PartyLedgerEntry[] = [
      entry('a', 'debit', '1000', '2026-01-05T00:00:00.000Z'),
      entry('b', 'credit', '300', '2026-02-10T00:00:00.000Z'),
      entry('c', 'debit', '200', '2026-03-01T00:00:00.000Z'),
      entry('d', 'credit', '50', '2026-04-01T00:00:00.000Z'),
      { ...entry('x', 'debit', '999', '2026-02-15T00:00:00.000Z'), partyId: 'other-party' },
    ];
    const statement = buildSettlementStatement({
      partyId: PARTY,
      entries,
      from: '2026-02-01T00:00:00.000Z',
      to: '2026-03-31T00:00:00.000Z',
    });
    expect(statement.openingBalanceRial).toBe('1000');
    expect(statement.rows.map((row) => row.description)).toEqual(['b', 'c']);
    expect(statement.rows[0]?.balanceRial).toBe('700');
    expect(statement.rows[1]?.balanceRial).toBe('900');
    expect(statement.closingBalanceRial).toBe('900');
  });

  it('use case صورت‌حساب از زیرمجموعهٔ طرف‌حساب ساخته می‌شود', async () => {
    const h = await harness();
    await postSettlementUseCase(h.deps, {
      organizationId: ORG,
      number: 'ST-200',
      partyId: PARTY,
      method: 'cash',
      amountRial: '4000',
      postedBy: 'acc-1',
    });
    const statement = await getSettlementStatement(
      { partyLedgerRepository: h.partyRepository },
      { organizationId: ORG, partyId: PARTY },
    );
    expect(statement.rows).toHaveLength(1);
    expect(statement.closingBalanceRial).toBe('-4000');
  });
});
