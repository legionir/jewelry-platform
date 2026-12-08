/**
 * Authorization context — نگاشت قابل‌تنظیم نقش به مجوز (DATA_MODEL §3).
 *
 * authorization.role_permissions: پیش‌فرض‌های پلتفرم نسخه‌دار در کد (seed) و
 * override سطح سازمان از پنل. مجوزهای خطرناک پلتفرمی هرگز از پنل سازمان قابل
 * اعطا نیستند (tenant نمی‌تواند permission سیستمی خطرناک بگیرد).
 */

import {
  ALL_PERMISSIONS,
  AUTHORIZATION_ROLES,
  PERMISSIONS_MATRIX,
  type AuthorizationPermission,
  type AuthorizationRole,
} from './permissions.js';
export type { AuthorizationPermission, AuthorizationRole };
import { AuthorizationError } from './errors.js';

/** نسخه seed پیش‌فرض‌های پلتفرم. */
export const ROLE_PERMISSIONS_SEED_VERSION = 1;

/**
 * مجوزهای خطرناک پلتفرمی: فقط platform_admin سیستمی؛ پنل سازمان حق اعطا/سلب
 * آن‌ها را ندارد.
 */
export const DANGEROUS_PLATFORM_PERMISSIONS: readonly AuthorizationPermission[] = [
  'platform:tenant_write',
  'platform:support_write',
  'platform:provider_write',
  'platform:outbox_replay',
  'platform:audit_read',
] as unknown as readonly AuthorizationPermission[];

/** effect نگاشت. */
export const RolePermissionEffect = {
  Allow: 'allow',
  Deny: 'deny',
} as const;

export type RolePermissionEffect = (typeof RolePermissionEffect)[keyof typeof RolePermissionEffect];

/** entity override سطح سازمان. */
export interface RolePermissionOverride {
  readonly id: string;
  readonly organizationId: string;
  readonly roleCode: AuthorizationRole;
  readonly permissionCode: AuthorizationPermission;
  readonly resourceScope: string;
  readonly effect: RolePermissionEffect;
  readonly seedVersion: number;
  readonly updatedBy: string | null;
  readonly updatedAt: Date;
}

/** ورودی ثبت override. */
export interface SetRolePermissionInput {
  id: string;
  organizationId: string;
  roleCode: AuthorizationRole;
  permissionCode: AuthorizationPermission;
  resourceScope?: string | undefined;
  effect?: RolePermissionEffect | undefined;
  updatedBy?: string | null | undefined;
  updatedAt?: Date | undefined;
}

/** اعتبارسنجی و ساخت override سازمانی. */
export function setRolePermission(input: SetRolePermissionInput): RolePermissionOverride {
  if (!(AUTHORIZATION_ROLES as readonly string[]).includes(input.roleCode)) {
    throw new AuthorizationError('INVALID_ROLE', 'نقش نامعتبر است.', 400);
  }
  if (!(ALL_PERMISSIONS as readonly string[]).includes(input.permissionCode)) {
    throw new AuthorizationError('UNKNOWN_PERMISSION', 'مجوز ناشناخته است.', 400);
  }
  if (
    (DANGEROUS_PLATFORM_PERMISSIONS as readonly string[]).includes(input.permissionCode)
  ) {
    throw new AuthorizationError(
      'DANGEROUS_PERMISSION',
      'این مجوز پلتفرمی از پنل سازمان قابل تغییر نیست.',
      403,
    );
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    roleCode: input.roleCode,
    permissionCode: input.permissionCode,
    resourceScope: input.resourceScope ?? 'organization',
    effect: input.effect ?? RolePermissionEffect.Allow,
    seedVersion: ROLE_PERMISSIONS_SEED_VERSION,
    updatedBy: input.updatedBy ?? null,
    updatedAt: input.updatedAt ?? new Date(),
  };
}

/** مجوزهای پیش‌فرض seed برای یک نقش (از PERMISSIONS_MATRIX). */
export function seedPermissionsFor(role: AuthorizationRole): readonly AuthorizationPermission[] {
  return PERMISSIONS_MATRIX[role] ?? [];
}

/**
 * ادغام seed و overrideها: deny سازمانی بر allow پایه غلبه می‌کند؛ allow
 * سازمانی فقط برای مجوزی اثر دارد که در seed همان نقش هم باشد یا غیرخطرناک
 * عمومی باشد (گسترش beyond-matrix ممنوع).
 */
export function resolveEffectivePermissions(
  role: AuthorizationRole,
  overrides: readonly RolePermissionOverride[],
): AuthorizationPermission[] {
  const allowed = new Set<AuthorizationPermission>(seedPermissionsFor(role));
  for (const o of overrides) {
    if (o.roleCode !== role) continue;
    if (o.effect === RolePermissionEffect.Deny) {
      allowed.delete(o.permissionCode);
    } else if ((seedPermissionsFor(role) as readonly string[]).includes(o.permissionCode)) {
      allowed.add(o.permissionCode);
    }
  }
  return [...allowed];
}
