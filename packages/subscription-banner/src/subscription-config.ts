/**
 * @jip/subscription-banner — توکن‌های تزریق و ارائه‌دهنده‌ی پیکربندی.
 *
 * در app.config.ts هر اپ:
 *   providers: [
 *     { provide: SUBSCRIPTION_AUTH_SOURCE, useExisting: AuthService },
 *     provideSubscriptionBanner(environment.apiBaseUrl),
 *   ]
 * که AuthService باید متدهای organizationId() (سیگنال) و authHeaders() را داشته باشد.
 */

import { InjectionToken, inject, type Provider } from '@angular/core';

/** منبع احراز هویت (سازگار ساختاری با AuthService همه‌ی اپ‌های صنفی). */
export interface SubscriptionAuthSource {
  organizationId: () => string | null;
  authHeaders: () => Record<string, string>;
}

/** پیکربندی مصرفی کامپوننت بنر. */
export interface SubscriptionBannerConfig {
  baseUrl: string;
  organizationId: () => string | null;
  headers: () => Record<string, string>;
  /** ساعت قابل تزریق برای تست/دمو. */
  now?: () => Date;
}

export const SUBSCRIPTION_AUTH_SOURCE = new InjectionToken<SubscriptionAuthSource>(
  'JIP_SUBSCRIPTION_AUTH_SOURCE',
);

export const SUBSCRIPTION_BANNER_CONFIG = new InjectionToken<SubscriptionBannerConfig>(
  'JIP_SUBSCRIPTION_BANNER_CONFIG',
);

/** ثبت پیکربندی بنر بر پایه‌ی منبع احراز هویت همین اپ. */
export function provideSubscriptionBanner(baseUrl: string): Provider {
  return {
    provide: SUBSCRIPTION_BANNER_CONFIG,
    useFactory: (): SubscriptionBannerConfig => {
      const source = inject(SUBSCRIPTION_AUTH_SOURCE);
      return {
        baseUrl,
        organizationId: () => source.organizationId(),
        headers: () => source.authHeaders(),
      };
    },
  };
}
