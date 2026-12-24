/**
 * Financial Accounting context — use case «معکوس‌کردن دفتر ورودی».
 */

import { createReversal } from '../domain/journal-entry.js';
import { FinancialError, JournalEntryNotFoundError } from '../domain/errors.js';
import { assertPeriodAllowsPosting, periodContainsDate } from '../domain/fiscal-period.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { FiscalPeriodRepository, JournalEntryRepository } from './ports.js';

/** وابستگی‌های use case معکوس‌کردن دفتر ورودی. */
export interface ReverseJournalEntryDeps {
  journalEntryRepository: JournalEntryRepository;
  /** اگر سازمان دورهٔ حسابداری داشته باشد، reversal در دورهٔ بسته/خارج بازه ممنوع است. */
  fiscalPeriodRepository?: FiscalPeriodRepository;
}

/** ورودی use case معکوس‌کردن دفتر ورودی. */
export interface ReverseJournalEntryInput {
  organizationId: string;
  journalEntryId: string;
  postedBy: string;
}

/** ساخت دفتر معکوس برای یک دفتر posted و ذخیرهٔ آن. */
export async function reverseJournalEntry(
  deps: ReverseJournalEntryDeps,
  input: ReverseJournalEntryInput,
): Promise<JournalEntry> {
  const original = await deps.journalEntryRepository.findById(input.organizationId, input.journalEntryId);
  if (original === null) {
    throw new JournalEntryNotFoundError(input.journalEntryId);
  }
  if (deps.fiscalPeriodRepository !== undefined) {
    const periods = await deps.fiscalPeriodRepository.listByOrganization(input.organizationId);
    if (periods.length > 0) {
      const period = periods.find((candidate) => periodContainsDate(candidate, original.date));
      if (period === undefined) {
        throw new FinancialError('JOURNAL_OUTSIDE_PERIOD', `تاریخ reversal (${original.date}) در بازهٔ هیچ دورهٔ حسابداری سازمان نیست.`);
      }
      assertPeriodAllowsPosting(period, original.date);
    }
  }
  const existing = await deps.journalEntryRepository.listReversalsOf(input.organizationId, original.id);
  const reversal = createReversal(
    {
      id: crypto.randomUUID(),
      organizationId: input.organizationId,
      original,
      postedAt: new Date(),
      postedBy: input.postedBy,
    },
    existing,
  );
  await deps.journalEntryRepository.create(reversal);
  return reversal;
}
