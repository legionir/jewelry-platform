/**
 * Financial Accounting context — use case «معکوس‌کردن دفتر ورودی».
 */

import { createReversal } from '../domain/journal-entry.js';
import { JournalEntryNotFoundError } from '../domain/errors.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { JournalEntryRepository } from './ports.js';

/** وابستگی‌های use case معکوس‌کردن دفتر ورودی. */
export interface ReverseJournalEntryDeps {
  journalEntryRepository: JournalEntryRepository;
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
