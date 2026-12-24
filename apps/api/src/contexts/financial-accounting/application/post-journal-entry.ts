/**
 * Financial Accounting context — use case «ثبت دفتر ورودی» (draft → posted).
 */

import { postJournalEntry } from '../domain/journal-entry.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import { JournalEntryNotFoundError, FinancialError } from '../domain/errors.js';
import { assertPeriodAllowsPosting, periodContainsDate } from '../domain/fiscal-period.js';
import type { FiscalPeriodRepository, JournalEntryRepository } from './ports.js';

/** وابستگی‌های use case ثبت دفتر ورودی. */
export interface PostJournalEntryDeps {
  journalEntryRepository: JournalEntryRepository;
  /** اگر سازمان دورهٔ حسابداری تعریف کرده باشد، ثبت در دورهٔ بسته/خارج بازه ممنوع است. */
  fiscalPeriodRepository?: FiscalPeriodRepository;
}

/** ورودی use case ثبت دفتر ورودی. */
export interface PostJournalEntryInput {
  organizationId: string;
  journalEntryId: string;
  postedBy: string;
}

/** انتقال دفتر از draft به posted و ذخیرهٔ نسخهٔ جدید. */
export async function postJournalEntryUseCase(
  deps: PostJournalEntryDeps,
  input: PostJournalEntryInput,
): Promise<JournalEntry> {
  const entry = await deps.journalEntryRepository.findById(input.organizationId, input.journalEntryId);
  if (entry === null) {
    throw new JournalEntryNotFoundError(input.journalEntryId);
  }
  if (deps.fiscalPeriodRepository !== undefined) {
    const periods = await deps.fiscalPeriodRepository.listByOrganization(input.organizationId);
    if (periods.length > 0) {
      const period = periods.find((candidate) => periodContainsDate(candidate, entry.date));
      if (period === undefined) {
        throw new FinancialError('JOURNAL_OUTSIDE_PERIOD', `تاریخ دفتر ${entry.date} در بازهٔ هیچ دورهٔ حسابداری سازمان نیست.`);
      }
      assertPeriodAllowsPosting(period, entry.date);
    }
  }
  const posted = postJournalEntry(entry, new Date(), input.postedBy);
  await deps.journalEntryRepository.create(posted);
  return posted;
}
