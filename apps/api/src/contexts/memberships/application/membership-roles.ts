/**
 * Memberships context — use caseهای نقش‌های scopeدار عضویت.
 */

import {
  assignMembershipRole,
  isAssignmentActive,
  revokeMembershipRole,
  type MembershipRoleAssignment,
  type RoleScopeType,
} from '../domain/membership-role.js';
import type { MembershipRole } from '../domain/membership.js';

/** پورت ذخیره تخصیص‌های نقش. */
export interface MembershipRoleRepository {
  create(assignment: MembershipRoleAssignment): Promise<MembershipRoleAssignment>;
  findActive(
    membershipId: string,
    roleCode: MembershipRole,
    scopeType: RoleScopeType,
  ): Promise<MembershipRoleAssignment | null>;
  listByMembership(membershipId: string): Promise<MembershipRoleAssignment[]>;
  update(assignment: MembershipRoleAssignment): Promise<MembershipRoleAssignment>;
}

/** وابستگی‌های مشترک. */
export interface MembershipRoleDeps {
  roleRepository: MembershipRoleRepository;
  membershipRepository: {
    findByOrganizationAndUser(organizationId: string, userId: string): Promise<{ id: string } | null>;
  };
  idGenerator: { generate(): string };
}

/** تخصیص نقش scopeدار به عضو (idempotent در برابر تخصیص فعال تکراری). */
export async function assignScopedRoleUseCase(
  deps: MembershipRoleDeps,
  input: {
    organizationId: string;
    userId: string;
    roleCode: MembershipRole;
    scopeType?: RoleScopeType;
    scopeId?: string | null;
    assignedBy?: string | null;
  },
): Promise<MembershipRoleAssignment> {
  const membership = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.userId,
  );
  if (membership === null) throw new Error('MEMBERSHIP_NOT_FOUND');
  const scopeType = input.scopeType ?? ('organization' as RoleScopeType);
  const existing = await deps.roleRepository.findActive(membership.id, input.roleCode, scopeType);
  if (existing !== null && existing.scopeId === (input.scopeId ?? null)) return existing;
  const assignment = assignMembershipRole({
    id: deps.idGenerator.generate(),
    membershipId: membership.id,
    organizationId: input.organizationId,
    roleCode: input.roleCode,
    scopeType,
    scopeId: input.scopeId ?? null,
    assignedBy: input.assignedBy ?? null,
  });
  return deps.roleRepository.create(assignment);
}

/** لغو تخصیص نقش. */
export async function revokeScopedRoleUseCase(
  deps: MembershipRoleDeps,
  input: { organizationId: string; userId: string; roleCode: MembershipRole; scopeType?: RoleScopeType },
): Promise<MembershipRoleAssignment> {
  const membership = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.userId,
  );
  if (membership === null) throw new Error('MEMBERSHIP_NOT_FOUND');
  const scopeType = input.scopeType ?? ('organization' as RoleScopeType);
  const existing = await deps.roleRepository.findActive(membership.id, input.roleCode, scopeType);
  if (existing === null) throw new Error('ASSIGNMENT_NOT_FOUND');
  return deps.roleRepository.update(revokeMembershipRole(existing));
}

/** فهرست تخصیص‌های فعال یک عضو. */
export async function listScopedRolesUseCase(
  deps: MembershipRoleDeps,
  input: { organizationId: string; userId: string },
): Promise<MembershipRoleAssignment[]> {
  const membership = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.userId,
  );
  if (membership === null) throw new Error('MEMBERSHIP_NOT_FOUND');
  const all = await deps.roleRepository.listByMembership(membership.id);
  return all.filter(isAssignmentActive);
}
