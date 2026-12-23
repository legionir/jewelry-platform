/**
 * @jip/subscription-banner — فروشگاه سیگنال پاسخ 403 با کد SUBSCRIPTION_INACTIVE.
 *
 * کلاینت‌های API هر اپ وقتی پاسخ 403 با کد SUBSCRIPTION_INACTIVE می‌گیرند
 * `notifyInactive()` را صدا می‌زنند تا بنر AppShell به حالت «تمدید» برود،
 * بدون اینکه کاربر پیام خام خطا ببیند.
 */

import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SubscriptionInactiveStore {
  private readonly state = signal(false);
  private readonly detailState = signal<string | null>(null);

  /** آیا آخرین درخواست سازمانی با SUBSCRIPTION_INACTIVE رد شده است؟ */
  readonly inactive = this.state.asReadonly();
  /** پیام سرور (در صورت وجود) برای نمایش در بنر. */
  readonly detail = this.detailState.asReadonly();

  notifyInactive(detail: string | null = null): void {
    this.detailState.set(detail);
    this.state.set(true);
  }

  clear(): void {
    this.state.set(false);
    this.detailState.set(null);
  }
}
