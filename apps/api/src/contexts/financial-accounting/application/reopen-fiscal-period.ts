/**
 * Financial Accounting context — use case «بازگشایی دورهٔ بسته».
 *
 * بازگشایی فقط با permission صریح و یک ورودی audit انجام می‌شود.
 */

import { reopenFiscalPeriod } from '../domain/fiscal-period.js';
import { createAuditEntry, latestAuditEntry } from '../domain/audit.js';
import { FinancialError } from '../domain/errors.js';
import type { FiscalPeriod } from '../domain/fiscal-period.js';
import type { FiscalPeriodRepository, AuditRepository } from './ports.js';

/** وابستگی‌های use case بازگشایی دوره. */
export interface ReopenFiscalPeriodDeps {
  fiscalPeriodRepository: FiscalPeriodRepository;
  auditRepository: AuditRepository;
}

/** ورودی use case بازگشایی دوره. */
export interface ReopenFiscalPeriodInput {
  organizationId: string;
  fiscalPeriodId: string;
  actorId: string;
  reason: string;
  hasPermission?: boolean;
  reopenedAt?: Date;
}

/** بازگشایی دوره با permission صریح و audit. */
export async function reopenFiscalPeriodUseCase(
  deps: ReopenFiscalPeriodDeps,
  input: ReopenFiscalPeriodInput,
): Promise<FiscalPeriod> {
  const period = await deps.fiscalPeriodRepository.findById(input.organizationId, input.fiscalPeriodId);
  if (period === null) {
    throw new FinancialError('FISCAL_PERIOD_NOT_FOUND', `دورهٔ حسابداری با شناسهٔ ${input.fiscalPeriodId} یافت نشد.`);
  }
  if (input.hasPermission !== true) {
    throw new FinancialError('PERIOD_REOPEN_FORBIDDEN', 'بازگشایی دورهٔ بسته فقط با permission صریح «fiscal-period:reopen» مجاز است.');
  }
  const reopenedAt = (input.reopenedAt ?? new Date()).toISOString();
  const auditId = crypto.randomUUID();
  const reopened = reopenFiscalPeriod(period, {
    actorId: input.actorId,
    reason: input.reason,
    auditEntryId: auditId,
    reopenedAt,
  });
  await deps.fiscalPeriodRepository.create(reopened);
  await deps.auditRepository.append(
    createAuditEntry(
      {
        id: auditId,
        organizationId: input.organizationId,
        action: 'fiscal_period.reopened',
        entityType: 'fiscal_period',
        entityId: reopened.id,
        actorId: input.actorId,
        occurredAt: reopenedAt,
        details: { fiscalYear: reopened.fiscalYear, sequence: reopened.sequence },
      },
      latestAuditEntry(await deps.auditRepository.listByOrganization(input.organizationId)),
    ),
  );
  return reopened;
}

