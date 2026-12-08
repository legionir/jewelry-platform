/**
 * Memberships context — نقش‌های چندگانه عضویت با scope (DATA_MODEL §3).
 *
 * organizations.membership_roles: یک عضویت می‌تواند چند نقش داشته باشد و هر
 * نقش به یک scope محدود شود (organization / branch / warehouse). نقش پایه
 * (Membership.role) سر جایش است؛ این entity نقش‌های تکمیلی scopeدار است و
 * acceptance «فقط انبارهای مجاز» و «scope شعبه/انبار» را پوشش می‌دهد.
 */

import { MEMBERSHIP_ROLES, type MembershipRole } from './membership.js';
import { MembershipError } from './errors.js';

/** نوع scope نقش. */
export const RoleScopeType = {
  Organization: 'organization',
  Branch: 'branch',
  Warehouse: 'warehouse',
} as const;

export type RoleScopeType = (typeof RoleScopeType)[keyof typeof RoleScopeType];

/** entity نقش scopeدار عضویت. */
export interface MembershipRoleAssignment {
  readonly id: string;
  readonly membershipId: string;
  readonly organizationId: string;
  readonly roleCode: MembershipRole;
  readonly scopeType: RoleScopeType;
  /** شناسه شعبه/انبار برای scopeهای محدود؛ برای organization تهی. */
  readonly scopeId: string | null;
  readonly assignedBy: string | null;
  readonly assignedAt: Date;
  readonly revokedAt: Date | null;
}

/** ورودی تخصیص نقش. */
export interface AssignRoleInput {
  id: string;
  membershipId: string;
  organizationId: string;
  roleCode: MembershipRole;
  scopeType?: RoleScopeType;
  scopeId?: string | null;
  assignedBy?: string | null;
  assignedAt?: Date;
}

/** تخصیص نقش scopeدار به عضویت. */
export function assignMembershipRole(input: AssignRoleInput): MembershipRoleAssignment {
  if (!((MEMBERSHIP_ROLES as readonly string[]).includes(input.roleCode))) {
    throw new MembershipError('INVALID_ROLE', 'نقش نامعتبر است.', 400);
  }
  const scopeType = input.scopeType ?? RoleScopeType.Organization;
  const scopeId = input.scopeId ?? null;
  if (scopeType === RoleScopeType.Organization && scopeId !== null) {
    throw new MembershipError('SCOPE_MISMATCH', 'scope سازمان شناسه نمی‌گیرد.', 400);
  }
  if (scopeType !== RoleScopeType.Organization && (scopeId === null || scopeId.length === 0)) {
    throw new MembershipError('SCOPE_REQUIRED', 'برای scope شعبه/انبار شناسه الزامی است.', 400);
  }
  return {
    id: input.id,
    membershipId: input.membershipId,
    organizationId: input.organizationId,
    roleCode: input.roleCode,
    scopeType,
    scopeId,
    assignedBy: input.assignedBy ?? null,
    assignedAt: input.assignedAt ?? new Date(),
    revokedAt: null,
  };
}

/** لغو تخصیص نقش. */
export function revokeMembershipRole(
  assignment: MembershipRoleAssignment,
  now?: Date,
): MembershipRoleAssignment {
  if (assignment.revokedAt !== null) {
    throw new MembershipError('ALREADY_REVOKED', 'این تخصیص قبلاً لغو شده است.', 409);
  }
  return { ...assignment, revokedAt: now ?? new Date() };
}

/** آیا تخصیص در لحظه داده‌شده فعال است؟ */
export function isAssignmentActive(assignment: MembershipRoleAssignment): boolean {
  return assignment.revokedAt === null;
}

/** فیلتر نقش‌های فعال اثرگذار روی یک scope (organization همیشه اثر دارد). */
export function activeRolesForScope(
  assignments: readonly MembershipRoleAssignment[],
  scopeType: RoleScopeType,
  scopeId: string | null,
): MembershipRole[] {
  const roles: MembershipRole[] = [];
  for (const a of assignments) {
    if (!isAssignmentActive(a)) continue;
    if (a.scopeType === RoleScopeType.Organization) {
      roles.push(a.roleCode);
    } else if (a.scopeType === scopeType && a.scopeId === scopeId) {
      roles.push(a.roleCode);
    }
  }
  return [...new Set(roles)];
}
