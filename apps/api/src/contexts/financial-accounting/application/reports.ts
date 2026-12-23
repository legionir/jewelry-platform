/**
 * Financial Accounting context — use caseهای گزارش‌های خواندنی.
 *
 * همهٔ گزارش‌ها بر پایهٔ خطوط دفتر محاسبه می‌شوند؛ هیچ cache‌ای خوانده نمی‌شود.
 */

import { computeTrialBalance, computePartyLedgerReport, computeAgingReport, DEFAULT_AGING_BUCKETS } from '../domain/reports.js';
import type { TrialBalance, PartyLedgerReportRow, AgingRow } from '../domain/reports.js';
import type { JournalEntryRepository } from './ports.js';

/** وابستگی‌های گزارش‌ها. */
export interface AccountingReportsDeps {
  journalEntryRepository: JournalEntryRepository;
}

/** گزارش Trial Balance برای یک سازمان. */
export async function getTrialBalance(
  deps: AccountingReportsDeps,
  input: { organizationId: string; status?: 'posted' | 'draft' | 'reversed' },
): Promise<TrialBalance> {
  const entries = await deps.journalEntryRepository.listByOrganization(input.organizationId);
  const filtered = input.status === undefined
    ? entries.filter((entry) => entry.status === 'posted')
    : entries.filter((entry) => entry.status === input.status);
  const lines = filtered.flatMap((entry) => entry.lines);
  return computeTrialBalance(lines);
}

/** گزارش طرف‌حساب بر پایهٔ خطوط دفتر. */
export async function getPartyLedgerReport(
  deps: AccountingReportsDeps,
  input: { organizationId: string; partyId?: string },
): Promise<PartyLedgerReportRow[]> {
  const entries = await deps.journalEntryRepository.listByOrganization(input.organizationId);
  const lines = entries
    .filter((entry) => entry.status === 'posted')
    .flatMap((entry) => entry.lines)
    .filter((line) => input.partyId === undefined || line.partyId === input.partyId);
  return computePartyLedgerReport(lines);
}

/** گزارش Aging برای یک طرف‌حساب. */
export async function getAgingReport(
  deps: AccountingReportsDeps,
  input: { organizationId: string; partyId: string; asOfDate: string },
): Promise<AgingRow[]> {
  const entries = await deps.journalEntryRepository.listByOrganization(input.organizationId);
  const posted = entries.filter((entry) => entry.status === 'posted');
  // خطوط و تاریخ‌ها باید هم‌طول و هم‌ترتیب باشند؛ فقط خطوط همین طرف‌حساب با
  // تاریخ سند خودش (نه زمان ثبت و نه خطوط سایر طرف‌حساب‌ها) وارد سن می‌شود.
  const pairs = posted.flatMap((entry) =>
    entry.lines
      .filter((line) => line.partyId === input.partyId)
      .map((line) => ({ line, date: entry.date })),
  );
  const lines = pairs.map((pair) => pair.line);
  const dates = pairs.map((pair) => pair.date);
  return computeAgingReport(lines, input.asOfDate, DEFAULT_AGING_BUCKETS, dates);
}

