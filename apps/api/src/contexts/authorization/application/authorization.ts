/**
 * Authorization application - permission checks and two-person approvals.
 */
import type { ApprovalDecision, ApprovalStatus, SensitiveApproval } from '../domain/approval.js';
import { createApproval, decideApproval } from '../domain/approval.js';
import { ApprovalNotFoundError, InvalidApprovalError } from '../domain/errors.js';
import type {
  AuthorizationPermission,
  AuthorizationRole,
  SensitiveAction,
} from '../domain/permissions.js';
import {
  AuthorizationPermission as Perms,
  PERMISSIONS_MATRIX,
  assertAuthorization,
  hasAuthorization,
  isSensitiveAction,
  requiredPermissionFor,
} from '../domain/permissions.js';
import type { ApprovalRepository, Clock, IdGenerator } from './ports.js';

export interface AuthorizationDeps {
  approvals: ApprovalRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** Input for a single permission check. */
export interface CheckPermissionInput {
  role: AuthorizationRole;
  permission: AuthorizationPermission;
}

/** Stateless permission check against PERMISSIONS_MATRIX. */
export function checkPermissionUseCase(input: CheckPermissionInput): { allowed: boolean } {
  return { allowed: hasAuthorization(input.role, input.permission) };
}

/** The whole matrix (for admin UI display). */
export function getMatrixUseCase(): Record<AuthorizationRole, readonly AuthorizationPermission[]> {
  return PERMISSIONS_MATRIX;
}

/** Input for requesting a sensitive approval. */
export interface RequestApprovalInput {
  organizationId: string;
  action: SensitiveAction;
  payload?: Record<string, unknown> | undefined;
  requesterRole: AuthorizationRole;
  requestedBy: string;
}

/**
 * Request a two-person approval. The requester must hold
 * auth:approval_request; the action itself executes only after a
 * different person approves (see decideApprovalUseCase).
 */
export async function requestApprovalUseCase(
  deps: AuthorizationDeps,
  input: RequestApprovalInput,
): Promise<SensitiveApproval> {
  assertAuthorization(input.requesterRole, Perms.ApprovalRequest);
  if (isSensitiveAction(input.action) === false) {
    throw new InvalidApprovalError('اقدام حساس شناخته‌شده نیست: ' + input.action);
  }
  const now = deps.clock.now();
  const approval = createApproval({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    action: input.action,
    payload: input.payload ?? {},
    requestedBy: input.requestedBy,
    requestedAt: now,
  });
  return deps.approvals.create(approval);
}

/** Input for deciding a sensitive approval. */
export interface DecideApprovalInput {
  organizationId: string;
  approvalId: string;
  deciderRole: AuthorizationRole;
  decidedBy: string;
  decision: ApprovalDecision;
  reason?: string | null | undefined;
}

/**
 * Decide a pending approval. The decider must hold auth:approval_decide
 * plus the permission the sensitive action requires, and must differ
 * from the requester (two-person rule enforced in decideApproval).
 * Approvals are organization-scoped: a foreign id reads as not found.
 */
export async function decideApprovalUseCase(
  deps: AuthorizationDeps,
  input: DecideApprovalInput,
): Promise<SensitiveApproval> {
  assertAuthorization(input.deciderRole, Perms.ApprovalDecide);
  const existing = await deps.approvals.findById(input.organizationId, input.approvalId);
  if (existing === null) {
    throw new ApprovalNotFoundError(input.approvalId);
  }
  assertAuthorization(input.deciderRole, requiredPermissionFor(existing.action as SensitiveAction));
  const decided = decideApproval(
    existing,
    {
      decidedBy: input.decidedBy,
      decision: input.decision,
      reason: input.reason ?? null,
    },
    deps.clock.now(),
  );
  return deps.approvals.update(decided);
}

/** List approvals of one organization, newest first. */
export async function listApprovalsUseCase(
  deps: AuthorizationDeps,
  organizationId: string,
  status?: ApprovalStatus | undefined,
): Promise<SensitiveApproval[]> {
  const items = await deps.approvals.listByOrg(organizationId);
  if (status === undefined) {
    return items;
  }
  return items.filter(function (a) {
    return a.status === status;
  });
}
