/**
 * Financial Accounting context — use case «بستن دورهٔ حسابداری».
 *
 * بستن فقط projection (carry-forward) تولید می‌کند؛ هیچ خط دفتری
 * بازنویسی، حذف یا جابه‌جایی نمی‌شود.
 */

import { closeFiscalPeriod, buildCarryForward, computePeriodTotals, periodContainsDate } from '../domain/fiscal-period.js';
import { createAuditEntry, latestAuditEntry } from '../domain/audit.js';
import { FinancialError } from '../domain/errors.js';
import type { FiscalPeriod } from '../domain/fiscal-period.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { FiscalPeriodRepository, JournalEntryRepository, AuditRepository } from './ports.js';

/** وابستگی‌های use case بستن دوره. */
export interface CloseFiscalPeriodDeps {
  fiscalPeriodRepository: FiscalPeriodRepository;
  journalEntryRepository: JournalEntryRepository;
  auditRepository: AuditRepository;
}

/** ورودی use case بستن دوره. */
export interface CloseFiscalPeriodInput {
  organizationId: string;
  fiscalPeriodId: string;
  closedBy: string;
  nextSequence: number;
  closedAt?: Date;
}

/** محاسبهٔ مجموع‌های دوره از دفترهای posted و درون بازهٔ دوره. */
function periodEntries(period: FiscalPeriod, entries: readonly JournalEntry[]): JournalEntry[] {
  return entries.filter(
    (entry) => entry.status === 'posted' && periodContainsDate(period, entry.date),
  );
}

/** بستن دوره: projection + audit؛ بدون تغییر خطوط دفتر. */
export async function closeFiscalPeriodUseCase(
  deps: CloseFiscalPeriodDeps,
  input: CloseFiscalPeriodInput,
): Promise<FiscalPeriod> {
  const period = await deps.fiscalPeriodRepository.findById(input.organizationId, input.fiscalPeriodId);
  if (period === null) {
    throw new FinancialError('FISCAL_PERIOD_NOT_FOUND', `دورهٔ حسابداری با شناسهٔ ${input.fiscalPeriodId} یافت نشد.`);
  }
  const entries = await deps.journalEntryRepository.listByOrganization(input.organizationId);
  const totals = computePeriodTotals(periodEntries(period, entries));
  const closedAt = (input.closedAt ?? new Date()).toISOString();
  const carryForward = buildCarryForward(period, totals, input.nextSequence, closedAt);
  const closed = closeFiscalPeriod(period, totals, carryForward, closedAt, input.closedBy);
  await deps.fiscalPeriodRepository.create(closed);
  await deps.auditRepository.append(
    createAuditEntry(
      {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        action: 'fiscal_period.closed',
        entityType: 'fiscal_period',
        entityId: closed.id,
        actorId: input.closedBy,
        occurredAt: closedAt,
        details: {
          fiscalYear: closed.fiscalYear,
          sequence: closed.sequence,
          debitRial: totals.debitRial,
          creditRial: totals.creditRial,
          journalEntryCount: totals.journalEntryIds.length,
        },
      },
      latestAuditEntry(await deps.auditRepository.listByOrganization(input.organizationId)),
    ),
  );
  return closed;
}

