/** Authorization unit tests: matrix coverage + two-person approvals. */
import { describe, expect, it } from 'vitest';
import { Permission, ROLE_PERMISSIONS } from '../memberships/index.js';
import type { MembershipRole } from '../memberships/index.js';
import {
  ALL_PERMISSIONS,
  AUTHORIZATION_ROLES,
  AuthorizationPermission,
  AuthorizationRole,
  PERMISSIONS_MATRIX,
  SENSITIVE_ACTIONS,
  assertAuthorization,
  hasAuthorization,
  isSensitiveAction,
  permissionsOf,
  requiredPermissionFor,
} from './domain/permissions.js';
import { ApprovalDecision, ApprovalStatus, createApproval, decideApproval, expireApproval } from './domain/approval.js';
import { AuthorizationForbiddenError, SelfApprovalError } from './domain/errors.js';
import {
  decideApprovalUseCase,
  listApprovalsUseCase,
  requestApprovalUseCase,
} from './application/authorization.js';
import { InMemoryApprovalRepository } from './infrastructure/in-memory.repositories.js';

function deps() {
  let n = 0;
  return {
    approvals: new InMemoryApprovalRepository(),
    clock: { now: () => new Date('2026-03-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'a-' + (++n) },
  };
}

describe('PERMISSIONS_MATRIX', () => {
  it('covers every membership base permission with no drift', () => {
    const base = Object.values(Permission) as string[];
    expect(base).toHaveLength(15);
    for (const role of AUTHORIZATION_ROLES) {
      const matrix = PERMISSIONS_MATRIX[role] as readonly string[];
      const expected = ROLE_PERMISSIONS[role as MembershipRole] as readonly string[];
      for (const p of expected) {
        expect(matrix.indexOf(p) >= 0).toBe(true);
      }
    }
    const all = ALL_PERMISSIONS as readonly string[];
    for (const p of base) {
      expect(all.indexOf(p) >= 0).toBe(true);
    }
  });

  it('grants owner every permission and keeps viewer read-only', () => {
    expect(permissionsOf(AuthorizationRole.Owner)).toHaveLength(ALL_PERMISSIONS.length);
    expect(permissionsOf(AuthorizationRole.Admin)).toHaveLength(ALL_PERMISSIONS.length);
    const viewer = permissionsOf(AuthorizationRole.Viewer);
    expect(viewer).toHaveLength(10);
    expect(hasAuthorization(AuthorizationRole.Viewer, AuthorizationPermission.OrgRead)).toBe(true);
    expect(hasAuthorization(AuthorizationRole.Viewer, AuthorizationPermission.CatalogWrite)).toBe(false);
    expect(hasAuthorization(AuthorizationRole.Viewer, AuthorizationPermission.PlatformTenantWrite)).toBe(false);
    expect(hasAuthorization(AuthorizationRole.Viewer, AuthorizationPermission.ApprovalDecide)).toBe(false);
    expect(hasAuthorization(AuthorizationRole.Manager, AuthorizationPermission.ApprovalRequest)).toBe(true);
    expect(hasAuthorization(AuthorizationRole.Manager, AuthorizationPermission.ApprovalDecide)).toBe(false);
    expect(hasAuthorization(AuthorizationRole.Accountant, AuthorizationPermission.LedgerWrite)).toBe(true);
    expect(hasAuthorization(AuthorizationRole.Warehouse, AuthorizationPermission.WarehouseWrite)).toBe(true);
    expect(hasAuthorization(AuthorizationRole.Warehouse, AuthorizationPermission.LedgerWrite)).toBe(false);
  });

  it('assertAuthorization throws 403 for missing permission', () => {
    expect(function () {
      assertAuthorization(AuthorizationRole.Viewer, AuthorizationPermission.PlatformOutboxReplay);
    }).toThrow(AuthorizationForbiddenError);
  });

  it('every sensitive action maps to a real permission', () => {
    const actions = Object.keys(SENSITIVE_ACTIONS);
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      expect(isSensitiveAction(action)).toBe(true);
      const required = requiredPermissionFor(action as keyof typeof SENSITIVE_ACTIONS);
      expect((ALL_PERMISSIONS as readonly string[]).indexOf(required)).toBeGreaterThan(-1);
    }
    expect(isSensitiveAction('catalog:write')).toBe(false);
  });
});

describe('two-person approvals', () => {
  it('runs request then approve with two different people', async () => {
    const d = deps();
    const req = await requestApprovalUseCase(d, {
      organizationId: 'o1',
      action: 'tenant:suspend',
      payload: { reason: 'test' },
      requesterRole: AuthorizationRole.Manager,
      requestedBy: 'u-manager',
    });
    expect(req.status).toBe(ApprovalStatus.Pending);
    const done = await decideApprovalUseCase(d, {
      organizationId: 'o1',
      approvalId: req.id,
      deciderRole: AuthorizationRole.Owner,
      decidedBy: 'u-owner',
      decision: ApprovalDecision.Approve,
    });
    expect(done.status).toBe(ApprovalStatus.Approved);
    expect(done.decidedBy).toBe('u-owner');
  });

  it('forbids self-approval even for owners', async () => {
    const d = deps();
    const req = await requestApprovalUseCase(d, {
      organizationId: 'o1',
      action: 'provider:status',
      requesterRole: AuthorizationRole.Admin,
      requestedBy: 'u-admin',
    });
    await expect(
      decideApprovalUseCase(d, {
        organizationId: 'o1',
        approvalId: req.id,
        deciderRole: AuthorizationRole.Admin,
        decidedBy: 'u-admin',
        decision: ApprovalDecision.Approve,
      }),
    ).rejects.toThrow(SelfApprovalError);
  });

  it('rejects deciders without the action permission', async () => {
    const d = deps();
    const req = await requestApprovalUseCase(d, {
      organizationId: 'o1',
      action: 'outbox:replay',
      requesterRole: AuthorizationRole.Admin,
      requestedBy: 'u-admin',
    });
    await expect(
      decideApprovalUseCase(d, {
        organizationId: 'o1',
        approvalId: req.id,
        deciderRole: AuthorizationRole.Manager,
        decidedBy: 'u-manager',
        decision: ApprovalDecision.Approve,
      }),
    ).rejects.toThrow(AuthorizationForbiddenError);
  });

  it('rejects requests from roles without approval_request', async () => {
    const d = deps();
    await expect(
      requestApprovalUseCase(d, {
        organizationId: 'o1',
        action: 'ledger:adjust',
        requesterRole: AuthorizationRole.Viewer,
        requestedBy: 'u-viewer',
      }),
    ).rejects.toThrow(AuthorizationForbiddenError);
  });

  it('treats decided approvals as conflicts and isolates tenants', async () => {
    const d = deps();
    const req = await requestApprovalUseCase(d, {
      organizationId: 'o1',
      action: 'ledger:adjust',
      requesterRole: AuthorizationRole.Accountant,
      requestedBy: 'u-acc',
    });
    await decideApprovalUseCase(d, {
      organizationId: 'o1',
      approvalId: req.id,
      deciderRole: AuthorizationRole.Admin,
      decidedBy: 'u-admin',
      decision: ApprovalDecision.Reject,
      reason: 'not now',
    });
    await expect(
      decideApprovalUseCase(d, {
        organizationId: 'o1',
        approvalId: req.id,
        deciderRole: AuthorizationRole.Owner,
        decidedBy: 'u-owner',
        decision: ApprovalDecision.Approve,
      }),
    ).rejects.toThrow();
    await expect(
      decideApprovalUseCase(d, {
        organizationId: 'o2',
        approvalId: req.id,
        deciderRole: AuthorizationRole.Owner,
        decidedBy: 'u-owner',
        decision: ApprovalDecision.Approve,
      }),
    ).rejects.toThrow();
    const mine = await listApprovalsUseCase(d, 'o1');
    expect(mine).toHaveLength(1);
    const yours = await listApprovalsUseCase(d, 'o2');
    expect(yours).toHaveLength(0);
  });

  it('expires stale approvals in pure domain helpers', () => {
    const fresh = createApproval({
      id: 'x1',
      organizationId: 'o1',
      action: 'tenant:reactivate',
      requestedBy: 'u1',
      requestedAt: new Date('2026-03-01T00:00:00.000Z'),
    });
    expect(fresh.status).toBe(ApprovalStatus.Pending);
    const late = new Date('2026-03-10T00:00:00.000Z');
    expect(function () {
      decideApproval(fresh, { decidedBy: 'u2', decision: ApprovalDecision.Approve }, late);
    }).toThrow();
    expect(expireApproval(fresh, late).status).toBe(ApprovalStatus.Expired);
    expect(expireApproval(fresh, new Date('2026-03-01T01:00:00.000Z')).status).toBe(
      ApprovalStatus.Pending,
    );
  });
});
