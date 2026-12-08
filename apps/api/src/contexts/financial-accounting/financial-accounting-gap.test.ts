/**
 * Financial Accounting context — تست‌های تکمیلی برای قواعد شکست‌خورده.
 *
 * هدف: پوشش اعتبارسنجی خطوط دفتر، قواعد state transition چک،
 * ارتباط غیرمبهم سند مالی با reference و رد حساب‌های غیرفعال.
 */

import { describe, it, expect } from 'vitest';

import { createJournalEntry } from './domain/journal-entry.js';
import { createReceipt, updateChequeStatus } from './domain/receipt-payment.js';
import { createAccountUseCase } from './application/create-account.js';
import { createReceiptUseCase } from './application/create-receipt.js';
import { createPaymentUseCase } from './application/create-payment.js';
import { updateChequeStatusUseCase } from './application/update-cheque-status.js';
import {
  InMemoryAccountRepository,
  InMemoryJournalEntryRepository,
  InMemoryPartyLedgerRepository,
  InMemoryReceiptRepository,
  InMemoryPaymentRepository,
} from './infrastructure/in-memory.repositories.js';
import { ChequeNotFoundError, FinancialError } from './domain/errors.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const PARTY_A = 'party-0001';

interface Fixture {
  accountRepository: InMemoryAccountRepository;
  journalEntryRepository: InMemoryJournalEntryRepository;
  partyLedgerRepository: InMemoryPartyLedgerRepository;
  receiptRepository: InMemoryReceiptRepository;
  paymentRepository: InMemoryPaymentRepository;
  accounts: { cash: string; bank: string; receivable: string; payable: string };
}

interface SeedOptions {
  cashActive?: boolean;
  payableActive?: boolean;
}

async function seedAccounts(options: SeedOptions = {}): Promise<Fixture> {
  const accountRepository = new InMemoryAccountRepository();
  const journalEntryRepository = new InMemoryJournalEntryRepository();
  const partyLedgerRepository = new InMemoryPartyLedgerRepository();
  const receiptRepository = new InMemoryReceiptRepository();
  const paymentRepository = new InMemoryPaymentRepository();

  const cash = await createAccountUseCase({ accountRepository }, {
    organizationId: ORG_A,
    code: '1000',
    name: 'صندوق نقدی',
    type: 'asset',
    ...(options.cashActive === false ? { isActive: false } : {}),
  });
  const bank = await createAccountUseCase({ accountRepository }, {
    organizationId: ORG_A,
    code: '1100',
    name: 'حساب بانکی',
    type: 'asset',
  });
  const receivable = await createAccountUseCase({ accountRepository }, {
    organizationId: ORG_A,
    code: '1200',
    name: 'حساب دریافتنی مشتریان',
    type: 'asset',
  });
  const payable = await createAccountUseCase({ accountRepository }, {
    organizationId: ORG_A,
    code: '1300',
    name: 'حساب پرداختنی تأمین‌کنندگان',
    type: 'liability',
    ...(options.payableActive === false ? { isActive: false } : {}),
  });

  return {
    accountRepository,
    journalEntryRepository,
    partyLedgerRepository,
    receiptRepository,
    paymentRepository,
    accounts: { cash: cash.id, bank: bank.id, receivable: receivable.id, payable: payable.id },
  };
}

function line(accountId: string, direction: 'debit' | 'credit', amountRial: string, partyId?: string) {
  return {
    accountId,
    direction,
    amountRial,
    description: 'تراکنش آزمایشی',
    ...(partyId !== undefined ? { partyId } : {}),
  };
}

function expectFinancialError(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(FinancialError);
    expect((error as FinancialError).code).toBe(code);
    return;
  }
  throw new Error('انتظار بود خطای دامنه رخ دهد.');
}

describe('financial-accounting — اعتبارسنجی خطوط دفتر', () => {
  it('مبلغ صفر را رد می‌کند', () => {
    expectFinancialError(() =>
      createJournalEntry({
        id: crypto.randomUUID(),
        organizationId: ORG_A,
        number: 'JE-9001',
        date: '2026-01-05T00:00:00.000Z',
        description: 'خط صفر',
        lines: [line('acc-1', 'debit', '0'), line('acc-2', 'credit', '0')],
      }),
    'ZERO_LINE_AMOUNT');
  });

  it('جهت نامعتبر را رد می‌کند', () => {
    expectFinancialError(() =>
      createJournalEntry({
        id: crypto.randomUUID(),
        organizationId: ORG_A,
        number: 'JE-9002',
        date: '2026-01-05T00:00:00.000Z',
        description: 'جهت نامعتبر',
        lines: [
          { accountId: 'acc-1', direction: 'sideways' as never, amountRial: '1000', description: 'x' },
          line('acc-2', 'credit', '1000'),
        ],
      }),
    'INVALID_LINE_DIRECTION');
  });

  it('شناسهٔ حساب خالی را رد می‌کند', () => {
    expectFinancialError(() =>
      createJournalEntry({
        id: crypto.randomUUID(),
        organizationId: ORG_A,
        number: 'JE-9003',
        date: '2026-01-05T00:00:00.000Z',
        description: 'حساب خالی',
        lines: [line('   ', 'debit', '1000'), line('acc-2', 'credit', '1000')],
      }),
    'INVALID_LINE_ACCOUNT');
  });

  it('شناسهٔ طرف‌حساب خالی را رد می‌کند', () => {
    expectFinancialError(() =>
      createJournalEntry({
        id: crypto.randomUUID(),
        organizationId: ORG_A,
        number: 'JE-9004',
        date: '2026-01-05T00:00:00.000Z',
        description: 'طرف‌حساب خالی',
        lines: [line('acc-1', 'debit', '1000'), line('acc-2', 'credit', '1000', '   ')],
      }),
    'INVALID_LINE_PARTY');
  });
});

describe('financial-accounting — قواعد state transition چک', () => {
  it('pending → cleared مجاز است', () => {
    expect(updateChequeStatus('pending', 'cleared', 'CH-1')).toBe('cleared');
  });

  it('pending → bounced مجاز است', () => {
    expect(updateChequeStatus('pending', 'bounced', 'CH-1')).toBe('bounced');
  });

  it('cleared → bounced رد می‌شود', () => {
    expectFinancialError(() => updateChequeStatus('cleared', 'bounced', 'CH-1'), 'INVALID_CHEQUE_STATUS_TRANSITION');
  });

  it('bounced → cleared رد می‌شود', () => {
    expectFinancialError(() => updateChequeStatus('bounced', 'cleared', 'CH-1'), 'INVALID_CHEQUE_STATUS_TRANSITION');
  });

  it('گذار از وضعیت نامشخص رد می‌شود', () => {
    expectFinancialError(() => updateChequeStatus(null, 'cleared', 'CH-1'), 'INVALID_CHEQUE_STATUS_TRANSITION');
  });

  it('رسید چک‌دار بدون شماره چک رد می‌شود', () => {
    expectFinancialError(() =>
      createReceipt({
        id: crypto.randomUUID(),
        organizationId: ORG_A,
        partyId: PARTY_A,
        amountRial: '1000',
        method: 'cheque',
        journalEntryId: 'je-1',
      }),
    'INVALID_CHEQUE_NUMBER');
  });

  it('رسید با مبلغ صفر رد می‌شود', () => {
    expectFinancialError(() =>
      createReceipt({
        id: crypto.randomUUID(),
        organizationId: ORG_A,
        partyId: PARTY_A,
        amountRial: '0',
        method: 'cash',
        journalEntryId: 'je-1',
      }),
    'AMOUNT_MUST_BE_POSITIVE');
  });
});

describe('financial-accounting — ارتباط سند مالی با reference', () => {
  it('journalEntryId رسید به دفتر ذخیره‌شده اشاره دارد', async () => {
    const fixture = await seedAccounts();
    const result = await createReceiptUseCase(
      {
        receiptRepository: fixture.receiptRepository,
        journalEntryRepository: fixture.journalEntryRepository,
        accountRepository: fixture.accountRepository,
        partyLedgerRepository: fixture.partyLedgerRepository,
      },
      {
        organizationId: ORG_A,
        partyId: PARTY_A,
        amountRial: '750000',
        method: 'cash',
        description: 'رسید نقدی',
        postedBy: 'user-1',
        number: 'R-9001',
      },
    );
    const entry = await fixture.journalEntryRepository.findById(ORG_A, result.journalEntryId);
    expect(entry).not.toBeNull();
    expect(entry?.id).toBe(result.journalEntryId);
    expect(result.receipt.journalEntryId).toBe(result.journalEntryId);
  });

  it('journalEntryId پرداخت به دفتر ذخیره‌شده اشاره دارد', async () => {
    const fixture = await seedAccounts();
    const result = await createPaymentUseCase(
      {
        paymentRepository: fixture.paymentRepository,
        journalEntryRepository: fixture.journalEntryRepository,
        accountRepository: fixture.accountRepository,
        partyLedgerRepository: fixture.partyLedgerRepository,
      },
      {
        organizationId: ORG_A,
        partyId: PARTY_A,
        amountRial: '600000',
        method: 'bank',
        description: 'پرداخت به تأمین‌کننده',
        postedBy: 'user-1',
        number: 'P-9001',
      },
    );
    const entry = await fixture.journalEntryRepository.findById(ORG_A, result.journalEntryId);
    expect(entry).not.toBeNull();
    expect(entry?.id).toBe(result.journalEntryId);
    expect(result.payment.journalEntryId).toBe(result.journalEntryId);
  });
});

describe('financial-accounting — حساب‌های غیرفعال', () => {
  it('رسید با حساب صندوق غیرفعال رد می‌شود', async () => {
    const fixture = await seedAccounts({ cashActive: false });
    await expect(
      createReceiptUseCase(
        {
          receiptRepository: fixture.receiptRepository,
          journalEntryRepository: fixture.journalEntryRepository,
          accountRepository: fixture.accountRepository,
          partyLedgerRepository: fixture.partyLedgerRepository,
        },
        {
          organizationId: ORG_A,
          partyId: PARTY_A,
          amountRial: '100000',
          method: 'cash',
          description: 'رسید نقدی',
          postedBy: 'user-1',
          number: 'R-9002',
        },
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });

  it('پرداخت با حساب پرداختنی غیرفعال رد می‌شود', async () => {
    const fixture = await seedAccounts({ payableActive: false });
    await expect(
      createPaymentUseCase(
        {
          paymentRepository: fixture.paymentRepository,
          journalEntryRepository: fixture.journalEntryRepository,
          accountRepository: fixture.accountRepository,
          partyLedgerRepository: fixture.partyLedgerRepository,
        },
        {
          organizationId: ORG_A,
          partyId: PARTY_A,
          amountRial: '10000',
          method: 'cash',
          description: 'پرداخت نقدی',
          postedBy: 'user-1',
          number: 'P-9002',
        },
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });
});

describe('financial-accounting — چک ناشناس', () => {
  it('چک ناشناس خطای دامنه می‌دهد', async () => {
    const fixture = await seedAccounts();
    await expect(
      updateChequeStatusUseCase(
        { receiptRepository: fixture.receiptRepository, paymentRepository: fixture.paymentRepository },
        { organizationId: ORG_A, chequeId: 'cheque-unknown', status: 'cleared' },
      ),
    ).rejects.toBeInstanceOf(ChequeNotFoundError);
  });
});
