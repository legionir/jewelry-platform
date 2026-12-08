import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { ConsumerSessionService } from './consumer-session.service';

/**
 * نقش‌های منطقی اپ مصرف‌کننده.
 * کاتالوگ و فروشندگان برای همه آزاد است؛ استعلام و علاقه‌مندی با کلید
 * مصرف‌کننده ثبت می‌شود.
 */
export type ConsumerPermission = 'consumer.catalog.view' | 'consumer.inquiry.submit' | 'consumer.orders.view';

/** نگاشت مسیر به permission موردنیاز (مستندسازی و توسعه آینده). */
export const CONSUMER_PAGE_PERMISSION: Record<string, ConsumerPermission> = {
  '/catalog': 'consumer.catalog.view',
  '/sellers': 'consumer.catalog.view',
  '/inquiry': 'consumer.inquiry.submit',
  '/favorites': 'consumer.inquiry.submit',
};

/** Guard سبک مصرف‌کننده: ورود کامل برای صفحات خصوصی؛ مسیر عمومی آزاد است. */
export const consumerPermissionGuard: CanActivateFn = () => {
  inject(ConsumerSessionService);
  return true;
};