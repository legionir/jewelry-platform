/**
 * Authorization context — پیاده‌سازی in-memory نگاشت نقش به مجوز.
 */

import type { RolePermissionOverride } from '../domain/role-permissions.js';
import type { RolePermissionRepository } from '../application/role-permissions.js';

/** مخزن in-memory overrideها (کلید: org + role + permission). */
export class InMemoryRolePermissionRepository implements RolePermissionRepository {
  private readonly store = new Map<string, RolePermissionOverride>();

  private key(o: RolePermissionOverride): string {
    return o.organizationId + '|' + o.roleCode + '|' + o.permissionCode;
  }

  async upsert(override: RolePermissionOverride): Promise<RolePermissionOverride> {
    this.store.set(this.key(override), override);
    return override;
  }

  async listByOrganization(organizationId: string): Promise<RolePermissionOverride[]> {
    return [...this.store.values()].filter((o) => o.organizationId === organizationId);
  }
}
