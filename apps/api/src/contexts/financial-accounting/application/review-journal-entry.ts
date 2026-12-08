/**
 * Financial Accounting context — use case «بازبینی دفتر ورودی».
 *
 * بازبینی فقط با permission صریح مجاز است و یک ورودی audit می‌سازد.
 */

import { assertReviewPermission, assertReviewDecision, assertEntryReviewable } from '../domain/audit.js';
import { createAuditEntry, latestAuditEntry } from '../domain/audit.js';
import { FinancialError } from '../domain/errors.js';
import type { JournalReview } from '../domain/audit.js';
import type { JournalEntryRepository, AuditRepository, JournalReviewRepository } from './ports.js';

/** وابستگی‌های use case بازبینی. */
export interface ReviewJournalEntryDeps {
  journalEntryRepository: JournalEntryRepository;
  auditRepository: AuditRepository;
  journalReviewRepository: JournalReviewRepository;
}

/** ورودی use case بازبینی. */
export interface ReviewJournalEntryInput {
  organizationId: string;
  journalEntryId: string;
  reviewerId: string;
  decision: string;
  comment?: string;
  hasPermission?: boolean;
  reviewedAt?: Date;
}

/** ثبت تصمیم بازبینی با audit. */
export async function reviewJournalEntry(
  deps: ReviewJournalEntryDeps,
  input: ReviewJournalEntryInput,
): Promise<JournalReview> {
  if (input.hasPermission !== true) {
    throw new FinancialError('REVIEW_PERMISSION_DENIED', 'بازبینی دفتر فقط با permission صریح «journal:review» مجاز است.');
  }
  assertReviewPermission(input.reviewerId, true);
  assertReviewDecision(input.decision);
  const entry = await deps.journalEntryRepository.findById(input.organizationId, input.journalEntryId);
  if (entry === null) {
    throw new FinancialError('JOURNAL_ENTRY_NOT_FOUND', `دفتر ورودی با شناسهٔ ${input.journalEntryId} یافت نشد.`);
  }
  assertEntryReviewable(entry);
  const reviewedAt = (input.reviewedAt ?? new Date()).toISOString();
  const auditId = crypto.randomUUID();
  const review: JournalReview = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    journalEntryId: entry.id,
    reviewerId: input.reviewerId,
    decision: input.decision,
    comment: input.comment ?? null,
    reviewedAt,
    auditEntryId: auditId,
  };
  await deps.journalReviewRepository.create(review);
  await deps.auditRepository.append(
    createAuditEntry(
      {
        id: auditId,
        organizationId: input.organizationId,
        action: 'journal.reviewed',
        entityType: 'journal_entry',
        entityId: entry.id,
        actorId: input.reviewerId,
        occurredAt: reviewedAt,
        details: { decision: review.decision },
      },
      latestAuditEntry(await deps.auditRepository.listByOrganization(input.organizationId)),
    ),
  );
  return review;
}

