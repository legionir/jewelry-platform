import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';

/**
 * کدهای permission مربوط به اپ طلافروشی خرده‌فروش (همسو با APPLICATIONS.md §4 و
 * PERMISSIONS_MATRIX.md). قالب: `retailer.<resource>.<action>`.
 * هر route در app.routes.ts با یکی از این‌ها محافظت می‌شود.
 */
export const RetailerPermissions = {
  posSell: 'retailer.pos.sell',
  posRefund: 'retailer.pos.refund',
  productsRead: 'retailer.products.read',
  productsManage: 'retailer.products.update',
  purchasesRead: 'retailer.purchases.read',
  purchasesCreate: 'retailer.purchases.create',
  repairsRead: 'retailer.repairs.read',
  repairsManage: 'retailer.repairs.update',
  customersRead: 'retailer.customers.read',
  customersManage: 'retailer.customers.update',
  invoicesRead: 'retailer.invoices.read',
  reportsRead: 'retailer.reports.read',
} as const;

export type RetailerPermCode = (typeof RetailerPermissions)[keyof typeof RetailerPermissions];

export type RetailerRole = 'owner' | 'manager' | 'cashier';

const ALL: readonly RetailerPermCode[] = Object.values(RetailerPermissions);

/**
 * نگاشت نقش‌ها به permissionها:
 * - owner به همه‌چیز دسترسی دارد؛
 * - manager همه‌چیز به‌جز مرجوعی صندوق (retailer.pos.refund)؛
 * - cashier فقط فروش صندوق و مشاهده کاتالوگ.
 */
const ROLE_PERMISSIONS: Record<RetailerRole, readonly RetailerPermCode[]> = {
  owner: ALL,
  manager: ALL.filter((p) => p !== RetailerPermissions.posRefund),
  cashier: [RetailerPermissions.posSell, RetailerPermissions.productsRead],
};

/**
 * سرویس permission سمت اپ retailer.
 * تا وقتی backend/سشن نقش واقعی کاربر را ارائه نکرده، نقش از localStorage
 * خوانده می‌شود (کلید `retailer.role`)؛ هنگام اتصال به API جایگزین می‌شود.
 */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private role_: RetailerRole = roleFromLocation();

  get role(): RetailerRole {
    return this.role_;
  }

  setRole(role: RetailerRole): void {
    this.role_ = role;
  }

  /**
   * آیا کاربر مجاز به دسترسی به کد permission داده‌شده است؟
   */
  can(permission: RetailerPermCode): boolean {
    return ROLE_PERMISSIONS[this.role_].includes(permission);
  }
}

function roleFromLocation(): RetailerRole {
  try {
    const stored = globalThis.localStorage?.getItem('retailer.role');
    if (stored === 'owner' || stored === 'manager' || stored === 'cashier') {
      return stored;
    }
  } catch {
    // localStorage در دسترس نیست (مثلا SSR) — نقش پیش‌فرض
  }
  return 'owner';
}

/**
 * Route guard — مسیر را با یک کد permission محافظت می‌کند.
 */
export function permissionGuard(required: RetailerPermCode): CanActivateFn {
  return () => {
    const service = inject(PermissionService);
    const router = inject(Router);
    return service.can(required) ? true : router.createUrlTree(['/dashboard']);
  };
}
