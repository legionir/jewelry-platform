import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * کدهای permission اپ بنکدار (B2B). هر route در app.routes.ts با یکی
 * از این‌ها محافظت می‌شود. نقش‌ها تا اتصال سشن واقعی از localStorage
 * خوانده می‌شوند (کلید wholesaler.role).
 */
export const WholesalerPermissions = {
  rfqsRead: 'wholesaler.rfqs.read',
  rfqsCreate: 'wholesaler.rfqs.create',
  quotationsRead: 'wholesaler.quotations.read',
  quotationsDecide: 'wholesaler.quotations.decide',
  purchaseRead: 'wholesaler.purchase.read',
  purchaseManage: 'wholesaler.purchase.manage',
  salesRead: 'wholesaler.sales.read',
  salesManage: 'wholesaler.sales.manage',
  shipmentsRead: 'wholesaler.shipments.read',
  shipmentsManage: 'wholesaler.shipments.manage',
  tradeRead: 'wholesaler.trade.read',
  reportsRead: 'wholesaler.reports.read',
} as const;

export type WholesalerPermCode =
  (typeof WholesalerPermissions)[keyof typeof WholesalerPermissions];

export type WholesalerRole = 'owner' | 'manager' | 'clerk';

const ALL: readonly WholesalerPermCode[] = Object.values(WholesalerPermissions);

/**
 * owner همه‌چیز؛ manager همه‌چیز به‌جز مدیریت مرجوعی/بازگشت؛
 * clerk فقط مشاهده و ایجاد درخواست (بدون ثبت دریافت/ارسال/تغییر وضعیت).
 */
const ROLE_PERMISSIONS: Record<WholesalerRole, readonly WholesalerPermCode[]> = {
  owner: ALL,
  manager: ALL.filter(function (p) {
    return p !== WholesalerPermissions.purchaseManage;
  }),
  clerk: [
    WholesalerPermissions.rfqsRead,
    WholesalerPermissions.rfqsCreate,
    WholesalerPermissions.quotationsRead,
    WholesalerPermissions.purchaseRead,
    WholesalerPermissions.salesRead,
    WholesalerPermissions.shipmentsRead,
    WholesalerPermissions.tradeRead,
  ],
};

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly auth = inject(AuthService);

  get role(): WholesalerRole | null {
    const value = this.auth.role();
    if (value === 'owner' || value === 'manager' || value === 'clerk') {
      return value;
    }
    return null;
  }

  can(permission: WholesalerPermCode): boolean {
    const role = this.role;
    if (role === null) {
      return false;
    }
    return ROLE_PERMISSIONS[role].includes(permission);
  }
}

/** Route guard — مسیر را با یک کد permission محافظت می‌کند. */
export function permissionGuard(required: WholesalerPermCode): CanActivateFn {
  return function () {
    const service = inject(PermissionService);
    const router = inject(Router);
    if (service.can(required)) {
      return true;
    }
    return router.createUrlTree(['/dashboard']);
  };
}
