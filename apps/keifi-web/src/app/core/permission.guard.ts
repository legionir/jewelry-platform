import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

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
  private readonly auth = inject(AuthService);

  get role(): KeifiRole | null {
    const value = this.auth.role();
    if (value === 'owner' || value === 'manager' || value === 'clerk') {
      return value;
    }
    return null;
  }

  can(permission: KeifiPermCode): boolean {
    const role = this.role;
    if (role === null) {
      return false;
    }
    return ROLE_PERMISSIONS[role].includes(permission);
  }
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
