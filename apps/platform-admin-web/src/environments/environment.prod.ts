/**
 * پیکربندی محیط پروداکشن.
 * apiBaseUrl به‌صورت پیش‌فرض same-origin است و در زمان اجرا از
 * `window.__JIP_CONFIG__.apiBaseUrl` (تزریق‌شده در index.html یا سرور) خوانده می‌شود.
 */
export const environment = {
  production: true,
  apiBaseUrl:
    (globalThis as { __JIP_CONFIG__?: { apiBaseUrl?: string; platformKey?: string } }).__JIP_CONFIG__
      ?.apiBaseUrl ?? '',
  /**
   * کلید اپراتور پلتفرم در production از `window.__JIP_CONFIG__.platformKey`
   * (تزریق‌شده توسط سرور از env واقعی) خوانده می‌شود؛ مقدار پیش‌فرض خالی است
   * و اپراتور می‌تواند کلید را در مرورگر (localStorage) وارد کند.
   */
  platformKey:
    (globalThis as { __JIP_CONFIG__?: { platformKey?: string } }).__JIP_CONFIG__?.platformKey ?? '',
};
