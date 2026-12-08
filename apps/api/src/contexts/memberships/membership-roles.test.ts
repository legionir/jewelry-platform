import { describe, expect, it } from 'vitest';
import {
  assignScopedRoleUseCase,
  listScopedRolesUseCase,
  revokeScopedRoleUseCase,
} from './application/membership-roles.js';
import { InMemoryMembershipRoleRepository } from './infrastructure/membership-role.repository.js';
import { MembershipRole } from './domain/membership.js';
import { RoleScopeType } from './domain/membership-role.js';

const deps = (membershipId = 'm-1') => ({
  roleRepository: new InMemoryMembershipRoleRepository(),
  membershipRepository: {
    findByOrganizationAndUser: async () => ({ id: membershipId }),
  },
  idGenerator: { generate: () => crypto.randomUUID() },
});

describe('membership scoped roles (DATA_MODEL §3)', () => {
  it('تخصیص نقش انبار با scopeId معتبر ثبت می‌شود', async () => {
    const d = deps();
    const a = await assignScopedRoleUseCase(d, {
      organizationId: 'org-1',
      userId: 'u-1',
      roleCode: MembershipRole.Warehouse,
      scopeType: RoleScopeType.Warehouse,
      scopeId: 'wh-1',
    });
    expect(a.scopeId).toBe('wh-1');
    expect(a.revokedAt).toBeNull();
  });

  it('scope انبار بدون شناسه رد می‌شود', async () => {
    const d = deps();
    await expect(
      assignScopedRoleUseCase(d, {
        organizationId: 'org-1',
        userId: 'u-1',
        roleCode: MembershipRole.Warehouse,
        scopeType: RoleScopeType.Warehouse,
      }),
    ).rejects.toThrow();
  });

  it('تخصیص تکراری فعال idempotent است', async () => {
    const d = deps();
    const first = await assignScopedRoleUseCase(d, {
      organizationId: 'org-1',
      userId: 'u-1',
      roleCode: MembershipRole.Manager,
    });
    const second = await assignScopedRoleUseCase(d, {
      organizationId: 'org-1',
      userId: 'u-1',
      roleCode: MembershipRole.Manager,
    });
    expect(second.id).toBe(first.id);
  });

  it('لغو و فهرست فعال‌ها', async () => {
    const d = deps();
    await assignScopedRoleUseCase(d, {
      organizationId: 'org-1',
      userId: 'u-1',
      roleCode: MembershipRole.Warehouse,
      scopeType: RoleScopeType.Warehouse,
      scopeId: 'wh-1',
    });
    await revokeScopedRoleUseCase(d, {
      organizationId: 'org-1',
      userId: 'u-1',
      roleCode: MembershipRole.Warehouse,
      scopeType: RoleScopeType.Warehouse,
    });
    const list = await listScopedRolesUseCase(d, { organizationId: 'org-1', userId: 'u-1' });
    expect(list).toHaveLength(0);
  });
});
