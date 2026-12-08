/**
 * Financial Accounting context — دفتر ثبت رویدادهای حسابرسی‌پذیر.
 *
 * هر ورودی یک hash زنجیره‌ای دارد؛ ورودی بعدی hash ورودی قبلی را
 * شامل می‌شود تا حذف یا جابه‌جایی رویدادها قابل تشخیص باشد.
 */

import { createHash } from 'node:crypto';
import { FinancialError } from './errors.js';

/** رویدادهای قابل ثبت در دفتر audit. */
export type AuditAction =
  | 'fiscal_period.closed'
  | 'fiscal_period.reopened'
  | 'reconciliation.count_recorded'
  | 'reconciliation.adjustment_posted'
  | 'journal.reviewed'
  | 'journal.reversed';

/** یک ورودی audit. */
export interface AuditEntry {
  id: string;
  organizationId: string;
  action: AuditAction | (string & {});
  entityType: string;
  entityId: string;
  actorId: string;
  occurredAt: string;
  details: Record<string, string | number | boolean>;
  previousHash: string | null;
  hash: string;
}

/** ورودی ساخت audit. */
export interface CreateAuditEntryInput {
  id: string;
  organizationId: string;
  action: AuditAction | (string & {});
  entityType: string;
  entityId: string;
  actorId: string;
  occurredAt: string;
  details?: Record<string, string | number | boolean>;
}

function assertNonEmpty(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new FinancialError('INVALID_AUDIT_FIELD', `فیلد «${field}» در audit نامعتبر است.`);
  }
}

/** ساخت ورودی audit با hash زنجیره‌ای. */
export function createAuditEntry(input: CreateAuditEntryInput, previous: AuditEntry | null = null): AuditEntry {
  assertNonEmpty(input.id, 'id');
  assertNonEmpty(input.organizationId, 'organizationId');
  assertNonEmpty(input.entityType, 'entityType');
  assertNonEmpty(input.entityId, 'entityId');
  assertNonEmpty(input.actorId, 'actorId');
  if (Number.isNaN(Date.parse(input.occurredAt))) {
    throw new FinancialError('INVALID_AUDIT_TIME', 'زمان audit نامعتبر است.');
  }
  const details = input.details ?? {};
  const payload = [
    previous?.hash ?? 'GENESIS',
    input.action,
    input.entityType,
    input.entityId,
    input.actorId,
    input.occurredAt,
    JSON.stringify(details),
  ].join('|');
  const hash = createHash('sha256').update(payload).digest('hex');
  return {
    id: input.id,
    organizationId: input.organizationId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    actorId: input.actorId,
    occurredAt: input.occurredAt,
    details,
    previousHash: previous?.hash ?? null,
    hash,
  };
}

/** آخرین ورودی یک فهرست audit (برای ادامهٔ زنجیره). */
export function latestAuditEntry(entries: readonly AuditEntry[]): AuditEntry | null {
  if (entries.length === 0) return null;
  return entries.reduce((latest, entry) => (entry.occurredAt >= latest.occurredAt ? entry : latest));
}

/** بازبینی فقط با permission صریح مجاز است. */
export function assertReviewPermission(reviewerId: string, hasPermission: boolean): void {
  if (typeof reviewerId !== 'string' || reviewerId.trim().length === 0) {
    throw new FinancialError('INVALID_REVIEWER', 'شناسهٔ بازبین نامعتبر است.');
  }
  if (hasPermission !== true) {
    throw new FinancialError('REVIEW_PERMISSION_DENIED', 'بازبینی دفتر فقط با permission صریح «journal:review» مجاز است.');
  }
}

/** تصمیم‌های ممکن در workflow بازبینی. */
export type ReviewDecision = 'approved' | 'rejected' | 'changes_requested';

const REVIEW_DECISIONS: readonly ReviewDecision[] = ['approved', 'rejected', 'changes_requested'];

/** اعتبارسنجی تصمیم بازبینی. */
export function assertReviewDecision(decision: string): asserts decision is ReviewDecision {
  if (!REVIEW_DECISIONS.includes(decision as ReviewDecision)) {
    throw new FinancialError('INVALID_REVIEW_DECISION', 'تصمیم بازبینی نامعتبر است.');
  }
}

/** دفتر قابل بازبینی باید posted باشد. */
export function assertEntryReviewable(entry: { status: string }): void {
  if (entry.status !== 'posted') {
    throw new FinancialError('ENTRY_NOT_REVIEWABLE', `دفتر با وضعیت «${entry.status}» قابل بازبینی نیست.`);
  }
}

/** یک رکورد بازبینی. */
export interface JournalReview {
  id: string;
  organizationId: string;
  journalEntryId: string;
  reviewerId: string;
  decision: ReviewDecision;
  comment: string | null;
  reviewedAt: string;
  auditEntryId: string;
}
