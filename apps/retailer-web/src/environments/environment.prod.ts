/**
 * پیکربندی محیط پروداکشن.
 * apiBaseUrl به‌صورت پیش‌فرض same-origin است و در زمان اجرا از
 * `window.__JIP_CONFIG__.apiBaseUrl` (تزریق‌شده در index.html یا سرور) خوانده می‌شود.
 */
export const environment = {
  production: true,
  apiBaseUrl:
    (globalThis as { __JIP_CONFIG__?: { apiBaseUrl?: string } }).__JIP_CONFIG__?.apiBaseUrl ?? '',
};
