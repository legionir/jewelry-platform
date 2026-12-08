/**
 * Financial Accounting context — use case «ثبت دفتر ورودی» (draft → posted).
 */

import { postJournalEntry } from '../domain/journal-entry.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import { JournalEntryNotFoundError } from '../domain/errors.js';
import type { JournalEntryRepository } from './ports.js';

/** وابستگی‌های use case ثبت دفتر ورودی. */
export interface PostJournalEntryDeps {
  journalEntryRepository: JournalEntryRepository;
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
  const posted = postJournalEntry(entry, new Date(), input.postedBy);
  await deps.journalEntryRepository.create(posted);
  return posted;
}
