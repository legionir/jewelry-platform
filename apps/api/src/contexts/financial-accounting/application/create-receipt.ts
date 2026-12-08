/**
 * Financial Accounting context — use case «ایجاد رسید» (دریافت پول).
 *
 * یک دفتر ورودی دوطرفه متناظر می‌سازد:
 * - debit: صندوق/بانک (بسته به روش)
 * - credit: حساب دریافتنی طرف‌حساب
 */

import { createReceipt } from '../domain/receipt-payment.js';
import type { Receipt } from '../domain/receipt-payment.js';
import { createJournalEntry, postJournalEntry } from '../domain/journal-entry.js';
import { createPartyLedgerEntry } from '../domain/party-subledger.js';
import { AccountNotFoundError, FinancialError } from '../domain/errors.js';
import type {
  AccountRepository,
  JournalEntryRepository,
  PartyLedgerRepository,
  ReceiptRepository,
} from './ports.js';

/** وابستگی‌های use case ایجاد رسید. */
export interface CreateReceiptDeps {
  receiptRepository: ReceiptRepository;
  journalEntryRepository: JournalEntryRepository;
  accountRepository: AccountRepository;
  partyLedgerRepository: PartyLedgerRepository;
}

/** ورودی use case ایجاد رسید. */
export interface CreateReceiptInput {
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

/** ساخت رسید و دفتر ورودی متناظر (debit صندوق/بانک، credit دریافتنی). */
export async function createReceiptUseCase(
  deps: CreateReceiptDeps,
  input: CreateReceiptInput,
): Promise<{ receipt: Receipt; journalEntryId: string }> {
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
  const receivable = await deps.accountRepository.findByCode(input.organizationId, '1200');
  if (receivable === null) {
    throw new AccountNotFoundError('1200');
  }
  if (!receivable.isActive) {
    throw new FinancialError('ACCOUNT_NOT_ACTIVE', `حساب «${receivable.code}» غیرفعال است.`);
  }

  const date = input.date ?? new Date();

  const draft = createJournalEntry({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    number: input.number,
    date: date.toISOString(),
    description: `رسید از طرف‌حساب ${input.partyId}: ${input.description}`,
    lines: [
      {
        accountId: cashOrBank.id,
        direction: 'debit',
        amountRial: input.amountRial,
        description: input.description,
      },
      {
        accountId: receivable.id,
        direction: 'credit',
        amountRial: input.amountRial,
        description: input.description,
        partyId: input.partyId,
      },
    ],
  });
  const posted = postJournalEntry(draft, date, input.postedBy);
  const savedEntry = await deps.journalEntryRepository.create(posted);

  const receipt = createReceipt({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    partyId: input.partyId,
    amountRial: input.amountRial,
    method: input.method,
    ...(input.chequeNumber !== undefined ? { chequeNumber: input.chequeNumber } : {}),
    ...(input.chequeDueDate !== undefined ? { chequeDueDate: input.chequeDueDate } : {}),
    journalEntryId: savedEntry.id,
  });
  const savedReceipt = await deps.receiptRepository.create(receipt);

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

  return { receipt: savedReceipt, journalEntryId: savedEntry.id };
}
