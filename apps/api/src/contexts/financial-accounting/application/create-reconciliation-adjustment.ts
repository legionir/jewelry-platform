/**
 * Financial Accounting context — use case «ایجاد adjustment تطبیق».
 *
 * adjustment به یک دفتر ورودی ارجاع می‌دهد؛ مقدار ledger هرگز مستقیم
 * ویرایش نمی‌شود.
 */

import { createAdjustment, assertAdjustmentMatchesVariance } from '../domain/reconciliation.js';
import { createAuditEntry, latestAuditEntry } from '../domain/audit.js';
import { FinancialError } from '../domain/errors.js';
import type { ReconciliationAdjustment } from '../domain/reconciliation.js';
import type { ReconciliationRepository, AuditRepository } from './ports.js';

/** وابستگی‌های use case adjustment. */
export interface CreateReconciliationAdjustmentDeps {
  reconciliationRepository: ReconciliationRepository;
  auditRepository: AuditRepository;
}

/** ورودی use case adjustment. */
export interface CreateReconciliationAdjustmentInput {
  id: string;
  organizationId: string;
  countId: string;
  journalEntryId: string;
  reason: string;
  approvedBy: string;
  createdAt?: string;
}

/** adjustment برای مغایرت؛ ledger دست‌نخورده می‌ماند. */
export async function createReconciliationAdjustmentUseCase(
  deps: CreateReconciliationAdjustmentDeps,
  input: CreateReconciliationAdjustmentInput,
): Promise<ReconciliationAdjustment> {
  const count = await deps.reconciliationRepository.findCountById(input.organizationId, input.countId);
  if (count === null) {
    throw new FinancialError('RECONCILIATION_COUNT_NOT_FOUND', `شمارش واقعی با شناسهٔ ${input.countId} یافت نشد.`);
  }
  const adjustment = createAdjustment(count, {
    id: input.id,
    organizationId: input.organizationId,
    countId: input.countId,
    journalEntryId: input.journalEntryId,
    reason: input.reason,
    approvedBy: input.approvedBy,
    createdAt: input.createdAt ?? new Date().toISOString(),
  });
  assertAdjustmentMatchesVariance(adjustment, count);
  await deps.reconciliationRepository.createAdjustment(adjustment);
  await deps.auditRepository.append(
    createAuditEntry(
      {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        action: 'reconciliation.adjustment_posted',
        entityType: 'reconciliation_adjustment',
        entityId: adjustment.id,
        actorId: input.approvedBy,
        occurredAt: adjustment.createdAt,
        details: {
          countId: count.id,
          journalEntryId: adjustment.journalEntryId,
          amountRial: adjustment.amountRial,
        },
      },
      latestAuditEntry(await deps.auditRepository.listByOrganization(input.organizationId)),
    ),
  );
  return adjustment;
}

