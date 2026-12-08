/**
 * Memberships context — پیاده‌سازی in-memory تخصیص‌های نقش (تست/توسعه).
 */

import type { MembershipRoleAssignment, RoleScopeType } from '../domain/membership-role.js';
import type { MembershipRole } from '../domain/membership.js';
import type { MembershipRoleRepository } from '../application/membership-roles.js';

/** مخزن in-memory تخصیص‌های نقش. */
export class InMemoryMembershipRoleRepository implements MembershipRoleRepository {
  private readonly store = new Map<string, MembershipRoleAssignment>();

  async create(assignment: MembershipRoleAssignment): Promise<MembershipRoleAssignment> {
    this.store.set(assignment.id, assignment);
    return assignment;
  }

  async findActive(
    membershipId: string,
    roleCode: MembershipRole,
    scopeType: RoleScopeType,
  ): Promise<MembershipRoleAssignment | null> {
    for (const a of this.store.values()) {
      if (
        a.membershipId === membershipId &&
        a.roleCode === roleCode &&
        a.scopeType === scopeType &&
        a.revokedAt === null
      ) {
        return a;
      }
    }
    return null;
  }

  async listByMembership(membershipId: string): Promise<MembershipRoleAssignment[]> {
    return [...this.store.values()].filter((a) => a.membershipId === membershipId);
  }

  async update(assignment: MembershipRoleAssignment): Promise<MembershipRoleAssignment> {
    this.store.set(assignment.id, assignment);
    return assignment;
  }
}
