export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:3000',
  /**
   * کلید اپراتور پلتفرم برای محیط توسعه (هم‌ارز PLATFORM_ADMIN_KEY در .env).
   * در build تولیدی این فایل با environment.prod.ts جایگزین می‌شود و کلید
   * از env واقعی می‌آید؛ هرگز مقدار dev را در production استفاده نکنید.
   */
  platformKey: 'dev-platform-key-local-2026',
};
