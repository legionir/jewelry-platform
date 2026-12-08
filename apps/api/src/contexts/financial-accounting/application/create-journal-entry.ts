/**
 * Financial Accounting context — use case «ایجاد دفتر ورودی در وضعیت draft».
 */

import { createJournalEntry } from '../domain/journal-entry.js';
import { JournalEntryNotFoundError } from '../domain/errors.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { JournalEntryRepository } from './ports.js';

/** وابستگی‌های use case ایجاد دفتر ورودی. */
export interface CreateJournalEntryDeps {
  journalEntryRepository: JournalEntryRepository;
}

/** ورودی use case ایجاد دفتر ورودی. */
export interface CreateJournalEntryInput {
  organizationId: string;
  number: string;
  date: Date;
  description: string;
  lines: readonly { accountId: string; direction: 'debit' | 'credit'; amountRial: string; description: string; partyId?: string }[];
}

/** ساخت دفتر ورودی draft و ذخیره آن. */
export async function createJournalEntryUseCase(
  deps: CreateJournalEntryDeps,
  input: CreateJournalEntryInput,
): Promise<JournalEntry> {
  const entry = createJournalEntry({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    number: input.number,
    date: input.date.toISOString(),
    description: input.description,
    lines: input.lines,
  });
  await deps.journalEntryRepository.create(entry);
  return entry;
}

/** دریافت یک دفتر ورودی بر اساس شناسه. */
export async function getJournalEntry(
  deps: CreateJournalEntryDeps,
  input: { organizationId: string; journalEntryId: string },
): Promise<JournalEntry> {
  const entry = await deps.journalEntryRepository.findById(input.organizationId, input.journalEntryId);
  if (entry === null) {
    throw new JournalEntryNotFoundError(input.journalEntryId);
  }
  return entry;
}
