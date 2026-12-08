import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';

/**
 * کدهای permission مربوط به context تولید (همسو با PERMISSIONS_MATRIX.md).
 * هر route در app.routes.ts با یکی از این‌ها محافظت می‌شود.
 */
export const ProductionPermissions = {
  ordersList: 'production.orders.read',
  ordersCreate: 'production.orders.create',
  ordersRelease: 'production.orders.approve',
  workOrdersList: 'production.work_orders.read',
  workOrdersManage: 'production.work_orders.update',
  karigarsList: 'production.karigars.read',
  karigarsManage: 'production.karigars.update',
  jobTicketsList: 'production.job_tickets.read',
  jobTicketsManage: 'production.job_tickets.update',
} as const;

export type PermCode = (typeof ProductionPermissions)[keyof typeof ProductionPermissions];

export type Role = 'owner' | 'admin' | 'karigar';

/** تعیین نقش از روی query param (برای تست/توسعه). */
export function roleFromQuery(query: Record<string, string | undefined>): Role {
  if (query['role'] === 'owner') return 'owner';
  if (query['role'] === 'karigar') return 'karigar';
  return 'admin';
}

/**
 * نقش جاری را از URL (query param) می‌خواند. این فقط برای توسعه/دمو است و
 * هرگز به‌عنوان امنیت استفاده نمی‌شود؛ enforce نهایی در API انجام می‌شود.
 */
function roleFromLocation(): Role {
  if (typeof window === 'undefined') return 'admin';
  const params = new URLSearchParams(window.location.search);
  return roleFromQuery({ role: params.get('role') ?? undefined });
}

/**
 * PermissionService — نگه‌داری حاکمیت دسترسی در UI.
 *
 * نقش جاری از query param (dev/demo) خوانده می‌شود؛ نقش‌های از پیش‌تعریف‌شده
 * (owner/admin/karigar) به‌صورت ساده مدل‌سازی می‌شوند؛ در نسخهٔ نهایی از
 * memberships/roles می‌آید. نکته: enforce نهایی همیشه در API/Application layer
 * انجام می‌شود؛ این سرویس فقط نمایش و مسیریابی را کنترل می‌کند.
 */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  /** نقش جاری — از query param (dev/demo) خوانده می‌شود؛ پیش‌فرض admin. */
  private role: Role = roleFromLocation();

  setRole(role: Role): void {
    this.role = role;
  }

  /**
   * آیا کاربر مجاز به دسترسی به کد permission داده‌شده است؟
   * نقش owner به همه‌چیز تولید دسترسی دارد؛ admin همه به‌جز موارد
   * «مدیریتی/تأیید» را دارد؛ karigar فقط مشاهدهٔ دستورهای کار و job ticket.
   */
  can(permission: PermCode): boolean {
    switch (this.role) {
      case 'owner':
        return true;
      case 'admin':
        return !permission.includes('.approve');
      case 'karigar':
        return (
          permission === ProductionPermissions.workOrdersList ||
          permission === ProductionPermissions.jobTicketsList ||
          permission === ProductionPermissions.jobTicketsManage
        );
    }
  }
}

/**
 * Route guard — مسیر را با یک کد permission محافظت می‌کند.
 */
export function permissionGuard(required: PermCode): CanActivateFn {
  return () => {
    const service = inject(PermissionService);
    const router = inject(Router);
    return service.can(required) ? true : router.createUrlTree(['/dashboard']);
  };
}
