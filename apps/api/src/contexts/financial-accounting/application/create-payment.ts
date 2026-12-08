/**
 * Financial Accounting context — use case «ایجاد پرداخت».
 *
 * یک دفتر ورودی دوطرفه متناظر می‌سازد:
 * - debit: حساب پرداختنی طرف‌حساب
 * - credit: صندوق/بانک (بسته به روش)
 */

import { createPayment } from '../domain/receipt-payment.js';
import type { Payment } from '../domain/receipt-payment.js';
import { createJournalEntry, postJournalEntry } from '../domain/journal-entry.js';
import { createPartyLedgerEntry } from '../domain/party-subledger.js';
import { AccountNotFoundError, FinancialError } from '../domain/errors.js';
import type {
  AccountRepository,
  JournalEntryRepository,
  PartyLedgerRepository,
  PaymentRepository,
} from './ports.js';

/** وابستگی‌های use case ایجاد پرداخت. */
export interface CreatePaymentDeps {
  paymentRepository: PaymentRepository;
  journalEntryRepository: JournalEntryRepository;
  accountRepository: AccountRepository;
  partyLedgerRepository: PartyLedgerRepository;
}

/** ورودی use case ایجاد پرداخت. */
export interface CreatePaymentInput {
  organizationId: string;
  partyId: string;
  amountRial: string;
  method: 'cash' | 'bank' | 'cheque';
  chequeNumber?: string | null;
  chequeDueDate?: string | null;
  description: string;
  postedBy: string;
  date?: Date;
  number: string;
}

/** ساخت پرداخت و دفتر ورودی متناظر (debit پرداختنی، credit صندوق/بانک). */
export async function createPaymentUseCase(
  deps: CreatePaymentDeps,
  input: CreatePaymentInput,
): Promise<{ payment: Payment; journalEntryId: string }> {
  const cashOrBank = await deps.accountRepository.findByCode(
    input.organizationId,
    input.method === 'cash' ? '1000' : '1100',
  );
  if (cashOrBank === null) {
    throw new AccountNotFoundError(input.method === 'cash' ? '1000' : '1100');
  }
  if (!cashOrBank.isActive) {
    throw new FinancialError('ACCOUNT_NOT_ACTIVE', `حساب «${cashOrBank.code}» غیرفعال است.`);
  }
  const payable = await deps.accountRepository.findByCode(input.organizationId, '1300');
  if (payable === null) {
    throw new AccountNotFoundError('1300');
  }
  if (!payable.isActive) {
    throw new FinancialError('ACCOUNT_NOT_ACTIVE', `حساب «${payable.code}» غیرفعال است.`);
  }

  const date = input.date ?? new Date();

  const draft = createJournalEntry({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    number: input.number,
    date: date.toISOString(),
    description: `پرداخت به طرف‌حساب ${input.partyId}: ${input.description}`,
    lines: [
      {
        accountId: payable.id,
        direction: 'debit',
        amountRial: input.amountRial,
        description: input.description,
        partyId: input.partyId,
      },
      {
        accountId: cashOrBank.id,
        direction: 'credit',
        amountRial: input.amountRial,
        description: input.description,
      },
    ],
  });
  const posted = postJournalEntry(draft, date, input.postedBy);
  const savedEntry = await deps.journalEntryRepository.create(posted);

  const payment = createPayment({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    partyId: input.partyId,
    amountRial: input.amountRial,
    method: input.method,
    ...(input.chequeNumber !== undefined ? { chequeNumber: input.chequeNumber } : {}),
    ...(input.chequeDueDate !== undefined ? { chequeDueDate: input.chequeDueDate } : {}),
    journalEntryId: savedEntry.id,
  });
  const savedPayment = await deps.paymentRepository.create(payment);

  // زیرمجموعهٔ طرف‌حساب: فقط خط‌های دفتر که به طرف‌حساب اشاره می‌کنند ورودی دارند.
  // جهت ورودی زیرمجموعه همان جهت خط دفتر است تا با قرارداد computePartyBalance
  // (debit = افزایش حساب دریافتنی، credit = کاهش) هم‌راستا باشد.
  for (const journalLine of posted.lines) {
    if (journalLine.partyId === undefined) {
      continue;
    }
    await deps.partyLedgerRepository.create(
      createPartyLedgerEntry({
        organizationId: input.organizationId,
        partyId: journalLine.partyId,
        journalEntryId: savedEntry.id,
        direction: journalLine.direction,
        amountRial: journalLine.amountRial,
        description: journalLine.description,
        postedAt: posted.postedAt ?? date.toISOString(),
      }),
    );
  }

  return { payment: savedPayment, journalEntryId: savedEntry.id };
}
