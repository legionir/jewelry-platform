/**
 * Financial Accounting context — تست‌های پذیرش فاز ۶ (P6.6).
 *
 * این فایل فقط تست اضافه می‌کند و معنای کد موجود را تغییر نمی‌دهد.
 * مرجع: jewelry-platform-spec/GOLD_AND_ACCOUNTING.md بخش ۹ (Invariants).
 *
 * پوشش: معیار ۱ (debit = credit)، معیار ۴ (posted غیرقابل تغییر)،
 * معیار ۶ (reversal معکوس)، و idempotency معکوس‌کردن.
 * معیارهای ۲/۳/۵ در gold-ledger-acceptance.test.ts پوشش داده شده‌اند.
 */

import { describe, it, expect } from 'vitest';

import {
  InMemoryAccountRepository,
  InMemoryJournalEntryRepository,
} from './infrastructure/in-memory.repositories.js';
import { createAccountUseCase } from './application/create-account.js';
import { createJournalEntryUseCase } from './application/create-journal-entry.js';
import { postJournalEntryUseCase } from './application/post-journal-entry.js';
import { reverseJournalEntry } from './application/reverse-journal-entry.js';
import {
  AlreadyPostedError,
  AlreadyReversedError,
  UnbalancedJournalError,
} from './domain/errors.js';
import {
  computeJournalTotals,
  isBalanced,
  assertReversalMirrors,
  assertReversalNeutralizes,
  netEffectOnAccount,
} from './domain/journal-entry.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const FIXED_DATE = new Date('2026-01-05T00:00:00.000Z');

interface Fixture {
  accountRepository: InMemoryAccountRepository;
  journalEntryRepository: InMemoryJournalEntryRepository;
  accounts: { cash: string; receivable: string; payable: string };
}

async function seed(): Promise<Fixture> {
  const accountRepository = new InMemoryAccountRepository();
  const journalEntryRepository = new InMemoryJournalEntryRepository();
  const cash = await createAccountUseCase(
    { accountRepository },
    { organizationId: ORG_A, code: '1000', name: 'صندوق نقدی', type: 'asset' },
  );
  const receivable = await createAccountUseCase(
    { accountRepository },
    { organizationId: ORG_A, code: '1200', name: 'حساب دریافتنی مشتریان', type: 'asset' },
  );
  const payable = await createAccountUseCase(
    { accountRepository },
    { organizationId: ORG_A, code: '1300', name: 'حساب پرداختنی تأمین‌کنندگان', type: 'liability' },
  );
  return {
    accountRepository,
    journalEntryRepository,
    accounts: { cash: cash.id, receivable: receivable.id, payable: payable.id },
  };
}

function line(accountId: string, direction: 'debit' | 'credit', amountRial: string) {
  return { accountId, direction, amountRial, description: 'تراکنش پذیرش' };
}

async function postBalanced(fixture: Fixture, number: string, amountRial: string): Promise<string> {
  const draft = await createJournalEntryUseCase(
    { journalEntryRepository: fixture.journalEntryRepository },
    {
      organizationId: ORG_A,
      number,
      date: FIXED_DATE,
      description: 'دفتر پذیرش ' + number,
      lines: [
        line(fixture.accounts.cash, 'debit', amountRial),
        line(fixture.accounts.receivable, 'credit', amountRial),
      ],
    },
  );
  await postJournalEntryUseCase(
    { journalEntryRepository: fixture.journalEntryRepository },
    { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-1' },
  );
  return draft.id;
}

describe('پذیرش فاز ۶ — معیار ۴: دفتر posted غیرقابل تغییر است', () => {
  it('ثبت دوبارهٔ یک دفتر posted با AlreadyPostedError رد می‌شود', async () => {
    const fixture = await seed();
    const id = await postBalanced(fixture, 'JE-C1', '300000');

    await expect(
      postJournalEntryUseCase(
        { journalEntryRepository: fixture.journalEntryRepository },
        { organizationId: ORG_A, journalEntryId: id, postedBy: 'user-2' },
      ),
    ).rejects.toBeInstanceOf(AlreadyPostedError);
  });

  it('بازنویسی ردیف posted با محتوای دیگر رد می‌شود و مقدار تغییر نمی‌کند', async () => {
    const fixture = await seed();
    const id = await postBalanced(fixture, 'JE-C2', '400000');
    const posted = await fixture.journalEntryRepository.findById(ORG_A, id);
    expect(posted?.status).toBe('posted');

    await expect(
      fixture.journalEntryRepository.create({
        ...posted!,
        lines: [
          line(fixture.accounts.cash, 'debit', '1'),
          line(fixture.accounts.receivable, 'credit', '1'),
        ],
      }),
    ).rejects.toBeInstanceOf(AlreadyPostedError);

    const unchanged = await fixture.journalEntryRepository.findById(ORG_A, id);
    expect(unchanged?.lines[0]?.amountRial).toBe('400000');
  });
});

describe('پذیرش فاز ۶ — معیار ۱: تعادل debit = credit', () => {
  it('هر دفتر posted در repository متوازن است', async () => {
    const fixture = await seed();
    await postBalanced(fixture, 'JE-A1', '150000');
    await postBalanced(fixture, 'JE-A2', '2750000');
    await postBalanced(fixture, 'JE-A3', '1');

    const entries = await fixture.journalEntryRepository.listByOrganization(ORG_A);
    const posted = entries.filter((entry) => entry.status === 'posted');
    expect(posted.length).toBe(3);

    for (const entry of posted) {
      const totals = computeJournalTotals(entry.lines);
      expect(totals.debitRial).toBe(totals.creditRial);
      expect(isBalanced(entry.lines)).toBe(true);
    }
  });

  it('دفتر نامتعادل ساخته نمی‌شود (UnbalancedJournalError)', async () => {
    const fixture = await seed();
    await expect(
      createJournalEntryUseCase(
        { journalEntryRepository: fixture.journalEntryRepository },
        {
          organizationId: ORG_A,
          number: 'JE-BAD',
          date: FIXED_DATE,
          description: 'دفتر نامتوازن',
          lines: [
            line(fixture.accounts.cash, 'debit', '100000'),
            line(fixture.accounts.receivable, 'credit', '99999'),
          ],
        },
      ),
    ).rejects.toBeInstanceOf(UnbalancedJournalError);

    const entries = await fixture.journalEntryRepository.listByOrganization(ORG_A);
    expect(entries).toHaveLength(0);
  });

  it('دفتر چندخطی متوازن پذیرفته می‌شود', async () => {
    const fixture = await seed();
    const draft = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-MULTI',
        date: FIXED_DATE,
        description: 'دفتر سه‌خطی',
        lines: [
          line(fixture.accounts.cash, 'debit', '60000'),
          line(fixture.accounts.payable, 'debit', '40000'),
          line(fixture.accounts.receivable, 'credit', '100000'),
        ],
      },
    );
    const totals = computeJournalTotals(draft.lines);
    expect(totals.debitRial).toBe('100000');
    expect(totals.creditRial).toBe('100000');
    expect(isBalanced(draft.lines)).toBe(true);
  });
});

describe('پذیرش فاز ۶ — معیار ۶: reversal معکوس است', () => {
  it('جهت‌ها معکوس و مبلغ‌ها برابر می‌مانند و اثر خالص صفر است', async () => {
    const fixture = await seed();
    const id = await postBalanced(fixture, 'JE-D1', '500000');
    const original = await fixture.journalEntryRepository.findById(ORG_A, id);
    expect(original).not.toBeNull();

    const reversal = await reverseJournalEntry(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: id, postedBy: 'user-2' },
    );

    expect(reversal.status).toBe('posted');
    expect(reversal.reversalOfId).toBe(id);
    expect(reversal.lines).toHaveLength(original!.lines.length);

    for (let index = 0; index < original!.lines.length; index += 1) {
      expect(reversal.lines[index]?.accountId).toBe(original!.lines[index]?.accountId);
      expect(reversal.lines[index]?.direction).not.toBe(original!.lines[index]?.direction);
      expect(reversal.lines[index]?.amountRial).toBe(original!.lines[index]?.amountRial);
    }

    expect(() => assertReversalMirrors(original!, reversal)).not.toThrow();
    expect(() => assertReversalNeutralizes(original!, reversal)).not.toThrow();
    expect(netEffectOnAccount(original!, reversal)).toEqual({});
  });

  it('reversal خودش متوازن است (debit = credit)', async () => {
    const fixture = await seed();
    const id = await postBalanced(fixture, 'JE-D2', '777000');
    const reversal = await reverseJournalEntry(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: id, postedBy: 'user-2' },
    );
    const totals = computeJournalTotals(reversal.lines);
    expect(totals.debitRial).toBe('777000');
    expect(totals.creditRial).toBe('777000');
  });
});

describe('پذیرش فاز ۶ — معیار ۳ (دفتری): idempotency معکوس‌کردن', () => {
  it('معکوس‌کردن دوباره AlreadyReversedError می‌دهد و ردیف تکراری نمی‌سازد', async () => {
    const fixture = await seed();
    const id = await postBalanced(fixture, 'JE-E1', '250000');

    const first = await reverseJournalEntry(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: id, postedBy: 'user-2' },
    );
    expect(first.status).toBe('posted');

    await expect(
      reverseJournalEntry(
        { journalEntryRepository: fixture.journalEntryRepository },
        { organizationId: ORG_A, journalEntryId: id, postedBy: 'user-3' },
      ),
    ).rejects.toBeInstanceOf(AlreadyReversedError);

    const reversals = await fixture.journalEntryRepository.listReversalsOf(ORG_A, id);
    expect(reversals).toHaveLength(1);
  });
});
