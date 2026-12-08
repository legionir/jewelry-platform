import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';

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
  private role_: WholesalerRole = roleFromLocation();

  get role(): WholesalerRole {
    return this.role_;
  }

  setRole(role: WholesalerRole): void {
    this.role_ = role;
  }

  can(permission: WholesalerPermCode): boolean {
    return ROLE_PERMISSIONS[this.role_].includes(permission);
  }
}

function roleFromLocation(): WholesalerRole {
  try {
    const stored = globalThis.localStorage?.getItem('wholesaler.role');
    if (stored === 'owner' || stored === 'manager' || stored === 'clerk') {
      return stored;
    }
  } catch {
    // localStorage در دسترس نیست — نقش پیش‌فرض
  }
  return 'owner';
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
