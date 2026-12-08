/**
 * Authorization context — use caseهای نگاشت نقش به مجوز.
 */

import {
  ROLE_PERMISSIONS_SEED_VERSION,
  resolveEffectivePermissions,
  setRolePermission,
  type AuthorizationPermission,
  type AuthorizationRole,
  type RolePermissionOverride,
} from '../domain/role-permissions.js';

/** پورت ذخیره overrideهای سازمانی. */
export interface RolePermissionRepository {
  upsert(override: RolePermissionOverride): Promise<RolePermissionOverride>;
  listByOrganization(organizationId: string): Promise<RolePermissionOverride[]>;
}

/** وابستگی‌های مشترک. */
export interface RolePermissionDeps {
  rolePermissionRepository: RolePermissionRepository;
  idGenerator: { generate(): string };
}

/** خوانش مجوزهای اثرگذار یک نقش (seed + overrideهای سازمان). */
export async function getRolePermissionsUseCase(
  deps: RolePermissionDeps,
  input: { organizationId: string; roleCode: AuthorizationRole },
): Promise<{ roleCode: AuthorizationRole; permissions: AuthorizationPermission[]; seedVersion: number }> {
  const all = await deps.rolePermissionRepository.listByOrganization(input.organizationId);
  return {
    roleCode: input.roleCode,
    permissions: resolveEffectivePermissions(input.roleCode, all),
    seedVersion: ROLE_PERMISSIONS_SEED_VERSION,
  };
}

/** ثبت/به‌روزرسانی override سازمانی برای یک نقش. */
export async function setRolePermissionUseCase(
  deps: RolePermissionDeps,
  input: {
    organizationId: string;
    roleCode: AuthorizationRole;
    permissionCode: AuthorizationPermission;
    resourceScope?: string | undefined;
    effect?: 'allow' | 'deny' | undefined;
    updatedBy?: string | null | undefined;
  },
): Promise<RolePermissionOverride> {
  const override = setRolePermission({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    roleCode: input.roleCode,
    permissionCode: input.permissionCode,
    resourceScope: input.resourceScope,
    effect: input.effect,
    updatedBy: input.updatedBy ?? null,
  });
  return deps.rolePermissionRepository.upsert(override);
}
