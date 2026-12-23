import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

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
 * نقش از عضویت واقعی کاربر (AuthService.role) خوانده می‌شود؛ بدون نقش
 * شناخته‌شده هیچ مجوزی صادر نمی‌شود (fail-closed).
 */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly auth = inject(AuthService);

  get role(): RetailerRole | null {
    const value = this.auth.role();
    if (value === 'owner' || value === 'manager' || value === 'cashier') {
      return value;
    }
    return null;
  }

  /**
   * آیا کاربر مجاز به دسترسی به کد permission داده‌شده است؟
   */
  can(permission: RetailerPermCode): boolean {
    const role = this.role;
    if (role === null) {
      return false;
    }
    return ROLE_PERMISSIONS[role].includes(permission);
  }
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
