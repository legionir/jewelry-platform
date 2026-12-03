/**
 * Memberships context — RBAC: مجوزها و نگاشت نقش → مجوزها.
 *
 * مجوزها رشته‌های ساختاریافته‌ی `<domain>:<action>` هستند تا بدون تغییر ساختار
 * بتوان مجوز جدید اضافه کرد. نگاشت نقش → مجوز تنها منبع حقیقت (single source of
 * truth) کنترل دسترسی است و در use caseها با `assertPermission` مصرف می‌شود.
 */

import { MembershipRole } from './membership.js';
import { InsufficientRoleError } from './errors.js';

/** مجوزهای شناخته‌شده‌ی پلتفرم. */
export const Permission = {
  // سازمان
  OrgRead: 'org:read',
  OrgUpdate: 'org:update',
  // اعضا و دعوت‌ها
  MemberRead: 'member:read',
  MemberInvite: 'member:invite',
  MemberRoleChange: 'member:role_change',
  MemberRemove: 'member:remove',
  // کاتالوگ محصولات
  CatalogRead: 'catalog:read',
  CatalogWrite: 'catalog:write',
  // سفارش‌ها
  OrderRead: 'order:read',
  OrderWrite: 'order:write',
  // دفتر مالی
  LedgerRead: 'ledger:read',
  LedgerWrite: 'ledger:write',
  // انبار
  WarehouseRead: 'warehouse:read',
  WarehouseWrite: 'warehouse:write',
  // گزارش‌ها
  ReportRead: 'report:read',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

/** نگاشت نقش → مجموعه مجوزها. */
export const ROLE_PERMISSIONS: Record<MembershipRole, readonly Permission[]> = {
  [MembershipRole.Owner]: [
    Permission.OrgRead,
    Permission.OrgUpdate,
    Permission.MemberRead,
    Permission.MemberInvite,
    Permission.MemberRoleChange,
    Permission.MemberRemove,
    Permission.CatalogRead,
    Permission.CatalogWrite,
    Permission.OrderRead,
    Permission.OrderWrite,
    Permission.LedgerRead,
    Permission.LedgerWrite,
    Permission.WarehouseRead,
    Permission.WarehouseWrite,
    Permission.ReportRead,
  ],
  [MembershipRole.Admin]: [
    Permission.OrgRead,
    Permission.OrgUpdate,
    Permission.MemberRead,
    Permission.MemberInvite,
    Permission.MemberRoleChange,
    Permission.MemberRemove,
    Permission.CatalogRead,
    Permission.CatalogWrite,
    Permission.OrderRead,
    Permission.OrderWrite,
    Permission.LedgerRead,
    Permission.LedgerWrite,
    Permission.WarehouseRead,
    Permission.WarehouseWrite,
    Permission.ReportRead,
  ],
  [MembershipRole.Manager]: [
    Permission.OrgRead,
    Permission.MemberRead,
    Permission.MemberInvite,
    Permission.CatalogRead,
    Permission.CatalogWrite,
    Permission.OrderRead,
    Permission.OrderWrite,
    Permission.WarehouseRead,
    Permission.WarehouseWrite,
    Permission.ReportRead,
  ],
  [MembershipRole.Accountant]: [
    Permission.OrgRead,
    Permission.MemberRead,
    Permission.OrderRead,
    Permission.LedgerRead,
    Permission.LedgerWrite,
    Permission.ReportRead,
  ],
  [MembershipRole.Warehouse]: [
    Permission.OrgRead,
    Permission.MemberRead,
    Permission.CatalogRead,
    Permission.OrderRead,
    Permission.WarehouseRead,
    Permission.WarehouseWrite,
  ],
  [MembershipRole.Viewer]: [
    Permission.OrgRead,
    Permission.MemberRead,
    Permission.CatalogRead,
    Permission.OrderRead,
    Permission.LedgerRead,
    Permission.WarehouseRead,
    Permission.ReportRead,
  ],
};

/** آیا نقش داده‌شده مجوز موردنیاز را دارد؟ */
export function hasPermission(
  role: MembershipRole,
  permission: Permission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * بررسی مجوز و در صورت نبود، پرتاب `InsufficientRoleError` (403).
 * @returns همان نقش (برای زنجیره‌سازی خوانا).
 */
export function assertPermission(
  role: MembershipRole,
  permission: Permission,
): MembershipRole {
  if (!hasPermission(role, permission)) {
    throw new InsufficientRoleError(role, permission);
  }
  return role;
}

/** همه‌ی مجوزهای یک نقش (برای نمایش در UI). */
export function permissionsOf(role: MembershipRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
