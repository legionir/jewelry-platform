import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { ConsumerSessionService } from './consumer-session.service';

/**
 * قاعده حریم خصوصی مصرف‌کننده: private listing، قیمت عمده و هزینه
 * تمام‌شده هرگز از API مصرف‌کننده خوانده نمی‌شوند؛ صفحات فقط نمای
 * عمومی (کاتالوگ عمومی و discovery) را رندر می‌کنند.
 */
export const CONSUMER_PRIVACY_NOTE = 'private listing هرگز در consumer API';

/** Guard صفحات مصرف‌کننده: نشست همیشه مجاز است (مهمان/کاربر). */
export const consumerPageGuard: CanActivateFn = () => {
  inject(ConsumerSessionService);
  return true;
};