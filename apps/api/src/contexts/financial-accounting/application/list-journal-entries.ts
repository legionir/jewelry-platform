/**
 * Financial Accounting context — use case «فهرست دفترهای ورودی».
 */

import type { JournalEntry } from '../domain/journal-entry.js';
import type { JournalEntryRepository } from './ports.js';

/** وابستگی‌های use case فهرست دفترهای ورودی. */
export interface ListJournalEntriesDeps {
  journalEntryRepository: JournalEntryRepository;
}

/** ورودی use case فهرست دفترهای ورودی. */
export interface ListJournalEntriesInput {
  organizationId: string;
  status?: 'draft' | 'posted' | 'reversed';
  limit?: number;
}

/** فهرست دفترهای ورودی یک سازمان با فیلتر اختیاری وضعیت. */
export async function listJournalEntries(
  deps: ListJournalEntriesDeps,
  input: ListJournalEntriesInput,
): Promise<JournalEntry[]> {
  const entries = await deps.journalEntryRepository.listByOrganization(input.organizationId);
  const filtered = input.status === undefined
    ? entries
    : entries.filter((entry) => entry.status === input.status);
  return filtered.slice(0, input.limit ?? filtered.length);
}
