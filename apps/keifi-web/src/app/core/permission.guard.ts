import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';

/**
 * کدهای permission اپ کیفی. نقش‌ها تا اتصال سشن واقعی از localStorage
 * خوانده می‌شوند (کلید keifi.role).
 */
export const KeifiPermissions = {
  templatesRead: 'keifi.templates.read',
  templatesManage: 'keifi.templates.manage',
  tradesRead: 'keifi.trades.read',
  tradesCreate: 'keifi.trades.create',
  tradesConfirm: 'keifi.trades.confirm',
  deliveriesManage: 'keifi.deliveries.manage',
  posRead: 'keifi.pos.read',
  posCreate: 'keifi.pos.create',
  repairsRead: 'keifi.repairs.read',
  repairsManage: 'keifi.repairs.manage',
} as const;

export type KeifiPermCode = (typeof KeifiPermissions)[keyof typeof KeifiPermissions];

export type KeifiRole = 'owner' | 'manager' | 'clerk';

const ALL: readonly KeifiPermCode[] = Object.values(KeifiPermissions);

const ROLE_PERMISSIONS: Record<KeifiRole, readonly KeifiPermCode[]> = {
  owner: ALL,
  manager: ALL.filter(function (p) {
    return p !== KeifiPermissions.tradesConfirm;
  }),
  clerk: [
    KeifiPermissions.templatesRead,
    KeifiPermissions.tradesRead,
    KeifiPermissions.tradesCreate,
    KeifiPermissions.posRead,
    KeifiPermissions.repairsRead,
  ],
};

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private role_: KeifiRole = roleFromLocation();

  get role(): KeifiRole {
    return this.role_;
  }

  setRole(role: KeifiRole): void {
    this.role_ = role;
  }

  can(permission: KeifiPermCode): boolean {
    return ROLE_PERMISSIONS[this.role_].includes(permission);
  }
}

function roleFromLocation(): KeifiRole {
  try {
    const stored = globalThis.localStorage?.getItem('keifi.role');
    if (stored === 'owner' || stored === 'manager' || stored === 'clerk') {
      return stored;
    }
  } catch {
    // localStorage در دسترس نیست — نقش پیش‌فرض
  }
  return 'owner';
}

/** Route guard — مسیر را با یک کد permission محافظت می‌کند. */
export function permissionGuard(required: KeifiPermCode): CanActivateFn {
  return function () {
    const service = inject(PermissionService);
    const router = inject(Router);
    if (service.can(required)) {
      return true;
    }
    return router.createUrlTree(['/dashboard']);
  };
}
