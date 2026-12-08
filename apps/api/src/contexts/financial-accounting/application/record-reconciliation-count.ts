/**
 * Financial Accounting context — use case «ثبت شمارش واقعی».
 *
 * مقدار ledger فقط خوانده و ثبت می‌شود؛ هرگز ویرایش مستقیم نمی‌شود.
 */

import { recordCount } from '../domain/reconciliation.js';
import { createAuditEntry, latestAuditEntry } from '../domain/audit.js';
import type { ReconciliationCount } from '../domain/reconciliation.js';
import type { ReconciliationRepository, AuditRepository } from './ports.js';

/** وابستگی‌های use case ثبت شمارش. */
export interface RecordReconciliationCountDeps {
  reconciliationRepository: ReconciliationRepository;
  auditRepository: AuditRepository;
}

/** ورودی use case ثبت شمارش. */
export interface RecordReconciliationCountInput {
  id: string;
  organizationId: string;
  accountId: string;
  counterId: string;
  witnessedBy: string;
  countedAt: string;
  location: string;
  method: string;
  ledgerAmountRial: string;
  physicalAmountRial: string;
  note?: string;
}

/** ثبت شمارش واقعی و audit؛ مقدار ledger تغییر نمی‌کند. */
export async function recordReconciliationCountUseCase(
  deps: RecordReconciliationCountDeps,
  input: RecordReconciliationCountInput,
): Promise<ReconciliationCount> {
  const count = recordCount(input);
  await deps.reconciliationRepository.createCount(count);
  await deps.auditRepository.append(
    createAuditEntry(
      {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        action: 'reconciliation.count_recorded',
        entityType: 'reconciliation_count',
        entityId: count.id,
        actorId: input.counterId,
        occurredAt: input.countedAt,
        details: {
          accountId: count.accountId,
          ledgerAmountRial: count.ledgerAmountRial,
          physicalAmountRial: count.physicalAmountRial,
          differenceRial: count.differenceRial,
          status: count.status,
        },
      },
      latestAuditEntry(await deps.auditRepository.listByOrganization(input.organizationId)),
    ),
  );
  return count;
}

