import { describe, expect, it } from 'vitest';
import {
  getRolePermissionsUseCase,
  setRolePermissionUseCase,
} from './application/role-permissions.js';
import { InMemoryRolePermissionRepository } from './infrastructure/role-permission.repository.js';
import { ROLE_PERMISSIONS_SEED_VERSION } from './domain/role-permissions.js';

const deps = () => ({
  rolePermissionRepository: new InMemoryRolePermissionRepository(),
  idGenerator: { generate: () => crypto.randomUUID() },
});

describe('role permissions mapping (DATA_MODEL §3)', () => {
  it('seed پیش‌فرض manager بارگذاری می‌شود', async () => {
    const d = deps();
    const res = await getRolePermissionsUseCase(d, { organizationId: 'org-1', roleCode: 'manager' });
    expect(res.seedVersion).toBe(ROLE_PERMISSIONS_SEED_VERSION);
    expect(res.permissions.length).toBeGreaterThan(0);
  });

  it('deny سازمانی مجوز پایه را سلب می‌کند', async () => {
    const d = deps();
    const before = await getRolePermissionsUseCase(d, { organizationId: 'org-1', roleCode: 'manager' });
    const target = before.permissions[0] as 'org:read';
    await setRolePermissionUseCase(d, {
      organizationId: 'org-1',
      roleCode: 'manager',
      permissionCode: target,
      effect: 'deny',
    });
    const after = await getRolePermissionsUseCase(d, { organizationId: 'org-1', roleCode: 'manager' });
    expect(after.permissions).not.toContain(target);
  });

  it('مجوز خطرناک پلتفرمی از پنل قابل تغییر نیست', async () => {
    const d = deps();
    await expect(
      setRolePermissionUseCase(d, {
        organizationId: 'org-1',
        roleCode: 'manager',
        permissionCode: 'platform:outbox_replay',
        effect: 'allow',
      }),
    ).rejects.toThrow();
  });
});
