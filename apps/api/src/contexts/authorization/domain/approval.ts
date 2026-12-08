/**
 * Authorization context - sensitive two-person approval entity.
 *
 * A sensitive action (tenant suspend, provider status change, outbox replay,
 * ledger adjustment) is requested by one person and must be decided by a
 * different person holding the action permission. All functions here are
 * pure: persistence is the repository job.
 */
import { ApprovalStateError, InvalidApprovalError, SelfApprovalError } from './errors.js';
import { isSensitiveAction } from './permissions.js';

/** Lifecycle of a sensitive approval. */
export const ApprovalStatus = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  Expired: 'expired',
} as const;

export type ApprovalStatus = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

/** Decision a second approver can record. */
export const ApprovalDecision = {
  Approve: 'approve',
  Reject: 'reject',
} as const;

export type ApprovalDecision = (typeof ApprovalDecision)[keyof typeof ApprovalDecision];

/** A stored two-person approval request. */
export interface SensitiveApproval {
  readonly id: string;
  readonly organizationId: string;
  readonly action: string;
  readonly payload: Record<string, unknown>;
  readonly requestedBy: string;
  readonly requestedAt: Date;
  readonly expiresAt: Date;
  readonly status: ApprovalStatus;
  readonly decidedBy: string | null;
  readonly decidedAt: Date | null;
  readonly reason: string | null;
}

/** Input for creating a new approval request. */
export interface CreateApprovalInput {
  id: string;
  organizationId: string;
  action: string;
  payload?: Record<string, unknown> | undefined;
  requestedBy: string;
  requestedAt?: Date | undefined;
  expiresAt?: Date | undefined;
}

/** Default time-to-live of an approval request: 48 hours. */
export const APPROVAL_TTL_MS = 48 * 60 * 60 * 1000;

/** Create a pending approval request for a known sensitive action. */
export function createApproval(input: CreateApprovalInput): SensitiveApproval {
  if (input.organizationId.length === 0) {
    throw new InvalidApprovalError('شناسه سازمان الزامی است.');
  }
  if (input.requestedBy.length === 0) {
    throw new InvalidApprovalError('شناسه درخواست‌کننده الزامی است.');
  }
  if (isSensitiveAction(input.action) === false) {
    throw new InvalidApprovalError('اقدام حساس شناخته‌شده نیست: ' + input.action);
  }
  const requestedAt = input.requestedAt ?? new Date();
  const expiresAt = input.expiresAt ?? new Date(requestedAt.getTime() + APPROVAL_TTL_MS);
  if (expiresAt.getTime() <= requestedAt.getTime()) {
    throw new InvalidApprovalError('مهلت تاییدیه باید بعد از زمان درخواست باشد.');
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    action: input.action,
    payload: input.payload ?? {},
    requestedBy: input.requestedBy,
    requestedAt,
    expiresAt,
    status: ApprovalStatus.Pending,
    decidedBy: null,
    decidedAt: null,
    reason: null,
  };
}

/** True when the approval window has passed. */
export function isApprovalExpired(
  approval: Pick<SensitiveApproval, 'expiresAt'>,
  now: Date,
): boolean {
  return now.getTime() > approval.expiresAt.getTime();
}

/** Input for recording a second-person decision. */
export interface DecideApprovalInput {
  decidedBy: string;
  decision: ApprovalDecision;
  reason?: string | null | undefined;
  decidedAt?: Date | undefined;
}

/**
 * Record the second-person decision. Only a pending approval can be
 * decided, and the decider must differ from the requester (two-person rule).
 */
export function decideApproval(
  approval: SensitiveApproval,
  input: DecideApprovalInput,
  now: Date = new Date(),
): SensitiveApproval {
  if (approval.status !== ApprovalStatus.Pending) {
    throw new ApprovalStateError('این تاییدیه قبلا تعیین تکلیف شده است: ' + approval.status);
  }
  if (input.decidedBy.length === 0) {
    throw new InvalidApprovalError('شناسه تاییدکننده الزامی است.');
  }
  if (input.decidedBy === approval.requestedBy) {
    throw new SelfApprovalError();
  }
  const decidedAt = input.decidedAt ?? now;
  if (decidedAt.getTime() > approval.expiresAt.getTime()) {
    throw new ApprovalStateError('مهلت این تاییدیه گذشته است.');
  }
  if (input.decision === ApprovalDecision.Approve) {
    return {
      ...approval,
      status: ApprovalStatus.Approved,
      decidedBy: input.decidedBy,
      decidedAt,
      reason: input.reason ?? null,
    };
  }
  return {
    ...approval,
    status: ApprovalStatus.Rejected,
    decidedBy: input.decidedBy,
    decidedAt,
    reason: input.reason ?? null,
  };
}

/** Mark a pending approval as expired once its window has passed. */
export function expireApproval(
  approval: SensitiveApproval,
  now: Date = new Date(),
): SensitiveApproval {
  if (approval.status !== ApprovalStatus.Pending) {
    return approval;
  }
  if (isApprovalExpired(approval, now) === false) {
    return approval;
  }
  return { ...approval, status: ApprovalStatus.Expired };
}
