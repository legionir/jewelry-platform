/**
 * Financial Accounting context — تست‌های واحد با repositoryهای in-memory (بدون PostgreSQL).
 */

import { describe, it, expect } from 'vitest';

import {
  InMemoryAccountRepository,
  InMemoryJournalEntryRepository,
  InMemoryPartyLedgerRepository,
  InMemoryReceiptRepository,
  InMemoryPaymentRepository,
} from './infrastructure/in-memory.repositories.js';
import { createAccountUseCase } from './application/create-account.js';
import { listAccounts } from './application/list-accounts.js';
import { createJournalEntryUseCase } from './application/create-journal-entry.js';
import { postJournalEntryUseCase } from './application/post-journal-entry.js';
import { reverseJournalEntry } from './application/reverse-journal-entry.js';
import { getPartyBalance } from './application/get-party-balance.js';
import { listPartyLedger } from './application/list-party-ledger.js';
import { createReceiptUseCase } from './application/create-receipt.js';
import { createPaymentUseCase } from './application/create-payment.js';
import { updateChequeStatusUseCase } from './application/update-cheque-status.js';
import {
  AlreadyPostedError,
  AlreadyReversedError,
  ChequeStatusError,
  UnbalancedJournalError,
} from './domain/errors.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';
const PARTY_A = 'party-0001';

interface Fixture {
  accountRepository: InMemoryAccountRepository;
  journalEntryRepository: InMemoryJournalEntryRepository;
  partyLedgerRepository: InMemoryPartyLedgerRepository;
  receiptRepository: InMemoryReceiptRepository;
  paymentRepository: InMemoryPaymentRepository;
  accounts: { cash: string; bank: string; receivable: string; payable: string };
}

async function seedAccounts(): Promise<Fixture> {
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
    ...(partyId !== undefined ? { partyId: partyId } : {}),
  };
}

describe('financial-accounting — domain', () => {
  it('مبلغ را به‌صورت string عدد صحیح ریال نگه می‌دارد', async () => {
    const fixture = await seedAccounts();
    const entry = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-1001',
        date: new Date('2026-01-05T00:00:00.000Z'),
        description: 'حرکت آزمایشی',
        lines: [
          line(fixture.accounts.cash, 'debit', '150000'),
          line(fixture.accounts.receivable, 'credit', '150000'),
        ],
      },
    );
    expect(entry.lines[0]?.amountRial).toBe('150000');
    expect(typeof entry.lines[0]?.amountRial).toBe('string');
    expect(entry.lines[0]?.amountRial).not.toContain('.');
  });

  it('دفتر نامتوازن را با UnbalancedJournalError رد می‌کند', async () => {
    const fixture = await seedAccounts();
    await expect(
      createJournalEntryUseCase(
        { journalEntryRepository: fixture.journalEntryRepository },
        {
          organizationId: ORG_A,
          number: 'JE-1002',
          date: new Date('2026-01-05T00:00:00.000Z'),
          description: 'دفتر نامتوازن',
          lines: [
            line(fixture.accounts.cash, 'debit', '100000'),
            line(fixture.accounts.receivable, 'credit', '90000'),
          ],
        },
      ),
    ).rejects.toBeInstanceOf(UnbalancedJournalError);
  });

  it('دفتر متوازن قابل ثبت (post) می‌شود', async () => {
    const fixture = await seedAccounts();
    const draft = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-1003',
        date: new Date('2026-01-05T00:00:00.000Z'),
        description: 'حرکت متوازن',
        lines: [
          line(fixture.accounts.cash, 'debit', '200000'),
          line(fixture.accounts.receivable, 'credit', '200000'),
        ],
      },
    );
    expect(draft.status).toBe('draft');
    const posted = await postJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-1' },
    );
    expect(posted.status).toBe('posted');
    expect(posted.postedAt).not.toBeNull();
    expect(posted.postedBy).toBe('user-1');
  });

  it('دفتر posted append-only است و قابل ویرایش نیست', async () => {
    const fixture = await seedAccounts();
    const draft = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-1004',
        date: new Date('2026-01-05T00:00:00.000Z'),
        description: 'حرکت append-only',
        lines: [
          line(fixture.accounts.cash, 'debit', '300000'),
          line(fixture.accounts.receivable, 'credit', '300000'),
        ],
      },
    );
    await postJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-1' },
    );
    const posted = await fixture.journalEntryRepository.findById(ORG_A, draft.id);
    expect(posted?.status).toBe('posted');
    await expect(
      fixture.journalEntryRepository.create({ ...posted!, status: 'draft' } as never),
    ).rejects.toBeInstanceOf(AlreadyPostedError);
  });

  it('reversal اثر خالص صفر روی حساب‌ها ایجاد می‌کند', async () => {
    const fixture = await seedAccounts();
    const draft = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-1005',
        date: new Date('2026-01-05T00:00:00.000Z'),
        description: 'حرکت قابل معکوس',
        lines: [
          line(fixture.accounts.cash, 'debit', '400000'),
          line(fixture.accounts.receivable, 'credit', '400000'),
        ],
      },
    );
    await postJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-1' },
    );
    const reversal = await reverseJournalEntry(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-2' },
    );
    expect(reversal.status).toBe('posted');
    expect(reversal.reversalOfId).toBe(draft.id);
    expect(reversal.lines[0]?.direction).toBe('credit');
    expect(reversal.lines[1]?.direction).toBe('debit');
    expect(reversal.lines[0]?.amountRial).toBe('400000');
    expect(reversal.lines[1]?.amountRial).toBe('400000');
  });

  it('reversal idempotent است', async () => {
    const fixture = await seedAccounts();
    const draft = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-1006',
        date: new Date('2026-01-05T00:00:00.000Z'),
        description: 'حرکت قابل معکوس',
        lines: [
          line(fixture.accounts.cash, 'debit', '500000'),
          line(fixture.accounts.receivable, 'credit', '500000'),
        ],
      },
    );
    await postJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-1' },
    );
    const first = await reverseJournalEntry(
      { journalEntryRepository: fixture.journalEntryRepository },
      { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-2' },
    );
    await expect(
      reverseJournalEntry(
        { journalEntryRepository: fixture.journalEntryRepository },
        { organizationId: ORG_A, journalEntryId: draft.id, postedBy: 'user-2' },
      ),
    ).rejects.toBeInstanceOf(AlreadyReversedError);
    expect(first.status).toBe('posted');
  });

  it('createReceipt دفتر دوطرفه متناظر می‌سازد', async () => {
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
        number: 'R-2001',
      },
    );
    const entry = await fixture.journalEntryRepository.findById(ORG_A, result.journalEntryId);
    expect(entry?.status).toBe('posted');
    expect(entry?.lines).toHaveLength(2);
    expect(entry?.lines[0]?.direction).toBe('debit');
    expect(entry?.lines[1]?.direction).toBe('credit');
    expect(entry?.lines[0]?.amountRial).toBe('750000');
    expect(entry?.lines[1]?.amountRial).toBe('750000');
    expect(result.receipt.amountRial).toBe('750000');
    expect(result.receipt.method).toBe('cash');
  });

  it('createPayment دفتر دوطرفه متناظر می‌سازد', async () => {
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
        number: 'P-2001',
      },
    );
    const entry = await fixture.journalEntryRepository.findById(ORG_A, result.journalEntryId);
    expect(entry?.status).toBe('posted');
    expect(entry?.lines).toHaveLength(2);
    expect(entry?.lines[0]?.direction).toBe('debit');
    expect(entry?.lines[1]?.direction).toBe('credit');
    expect(entry?.lines[0]?.amountRial).toBe('600000');
    expect(entry?.lines[1]?.amountRial).toBe('600000');
    expect(result.payment.amountRial).toBe('600000');
    expect(result.payment.method).toBe('bank');
  });

  it('موجودی طرف‌حساب از زیرمجموعه درست محاسبه می‌شود', async () => {
    const fixture = await seedAccounts();
    await createReceiptUseCase(
      {
        receiptRepository: fixture.receiptRepository,
        journalEntryRepository: fixture.journalEntryRepository,
        accountRepository: fixture.accountRepository,
        partyLedgerRepository: fixture.partyLedgerRepository,
      },
      {
        organizationId: ORG_A,
        partyId: PARTY_A,
        amountRial: '1000000',
        method: 'cash',
        description: 'رسید اول',
        postedBy: 'user-1',
        number: 'R-2002',
      },
    );
    await createPaymentUseCase(
      {
        paymentRepository: fixture.paymentRepository,
        journalEntryRepository: fixture.journalEntryRepository,
        accountRepository: fixture.accountRepository,
        partyLedgerRepository: fixture.partyLedgerRepository,
      },
      {
        organizationId: ORG_A,
        partyId: PARTY_A,
        amountRial: '400000',
        method: 'cash',
        description: 'پرداخت به طرف‌حساب',
        postedBy: 'user-1',
        number: 'P-2002',
      },
    );
    const balance = await getPartyBalance(
      { partyLedgerRepository: fixture.partyLedgerRepository },
      { organizationId: ORG_A, partyId: PARTY_A },
    );
    // قرارداد computePartyBalance: debit = افزایش بدهی طرف‌حساب، credit = کاهش؛
    // net مثبت یعنی طرف‌حساب بدهکار است. جهت ورودی زیرمجموعه همان جهت خط دفتر است.
    // رسید ۱٬۰۰۰٬۰۰۰ (خط دفتر credit دریافتنی) → زیرمجموعه credit؛
    // پرداخت ۴۰۰٬۰۰۰ (خط دفتر debit پرداختنی) → زیرمجموعه debit.
    // پس ۴۰۰٬۰۰۰ − ۱٬۰۰۰٬۰۰۰ = −۶۰۰٬۰۰۰ یعنی ما به طرف‌حساب بدهکاریم.
    expect(balance).toBe('-600000');
    const entries = await listPartyLedger(
      { partyLedgerRepository: fixture.partyLedgerRepository },
      { organizationId: ORG_A, partyId: PARTY_A },
    );
    expect(entries).toHaveLength(2); // فقط خطوط دفتری که partyId دارند ورودی زیرمجموعه می‌سازند (رسید: ۱، پرداخت: ۱)
  });

  it('انتقال وضعیت چک نامعتبر خطا می‌دهد', async () => {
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
        amountRial: '250000',
        method: 'cheque',
        chequeNumber: 'CH-999',
        description: 'رسید چک‌دار',
        postedBy: 'user-1',
        number: 'R-2003',
      },
    );
    await expect(
      updateChequeStatusUseCase(
        { receiptRepository: fixture.receiptRepository, paymentRepository: fixture.paymentRepository },
        { organizationId: ORG_A, chequeId: result.receipt.id, status: 'cleared' },
      ),
    ).resolves.toBeDefined();
    await expect(
      updateChequeStatusUseCase(
        { receiptRepository: fixture.receiptRepository, paymentRepository: fixture.paymentRepository },
        { organizationId: ORG_A, chequeId: result.receipt.id, status: 'bounced' },
      ),
    ).rejects.toBeInstanceOf(ChequeStatusError);
  });

  it('tenant-scoped است: دفتر دیگران دیده نمی‌شود', async () => {
    const fixture = await seedAccounts();
    const draft = await createJournalEntryUseCase(
      { journalEntryRepository: fixture.journalEntryRepository },
      {
        organizationId: ORG_A,
        number: 'JE-1007',
        date: new Date('2026-01-05T00:00:00.000Z'),
        description: 'حرکت سازمان A',
        lines: [
          line(fixture.accounts.cash, 'debit', '100000'),
          line(fixture.accounts.receivable, 'credit', '100000'),
        ],
      },
    );
    const other = await fixture.journalEntryRepository.findById(ORG_B, draft.id);
    expect(other).toBeNull();
    const accounts = await listAccounts(
      { accountRepository: fixture.accountRepository },
      { organizationId: ORG_B },
    );
    expect(accounts).toHaveLength(0);
  });
});
