# تصمیم‌های ۲۰۲۶-۱۲-۲۴ (ادامه)

## D-47 — تکمیل شاهد اجرایی ۰.۲: trustProxy، Swagger پروداکشن و لاگر ساخت‌یافته
- `buildApp` اکنون `logger?: FastifyBaseLogger` می‌گیرد و cast ندارد؛ تست لاگر pino ساخت‌یافته JSON با `requestId`/`req.url` را تأیید می‌کند.
- تست‌های runtime در `app.test.ts`: در production مسیر `/docs` پیش‌فرض ۴۰۴ و فقط با `SWAGGER_ENABLED=true` فعال؛ با `TRUST_PROXY=true` کلید rate-limit بر `X-Forwarded-For` است و بدون آن بر آدرس سوکت (دو XFF متفاوت از یک سوکت → ۴۲۹).
- local: `pnpm typecheck`, `pnpm lint` (۰ خطا), `pnpm test src/app.test.ts` (۶ تست).

## D-48 — تکمیل ۰.۵: پوشش خودکار route×role و رفع شکاف احراز هویت تیکت‌های پشتیبانی
- تست جدید `apps/api/src/app.route-coverage.test.ts` خروجی `printRoutes` را parse می‌کند و:
  - هر route غیرعمومی/غیرادمین را با هدرهای جعلی `x-user-id`، `x-organization-id` و `x-platform-key` بدون توکن می‌زند؛ هیچ‌کدام 2xx نمی‌دهند و مسیرهای دارای اعتبارسنجی schema قبل از hook، حداکثر ۴۰۰ می‌دهند.
  - همه routeهای `/admin` را بدون کلید معتبر تست می‌کند؛ نباید به handler برسند.
  - هر شش نقش را روی `GET`/`POST /catalog/families` طبق ماتریس `hasAuthorization` تست می‌کند؛ accountant (بدون `catalog:read`) و نقش‌های بدون `catalog:write` دقیقاً ۴۰۳ با `details.permission` می‌گیرند.
- **شکاف امنیتی واقعی که تست پیدا کرد:** `/admin/support/tickets*` چون در prefix معاف `/admin` بود، بدون هیچ توکنی با هدر `x-organization-id` قابل create/list/read بود. اصلاح:
  - `auth-guard` حالا `/admin` را فقط با `x-platform-key` منطبق با `PLATFORM_ADMIN_KEY` (مقایسه timing-safe) از JWT معاف می‌کند و `request.platformAdmin` را ست می‌کند؛ در غیر این صورت JWT لازم است.
  - `access-control` فقط وقتی `request.platformAdmin === true` باشد از عضویت معاف می‌کند؛ تیکت‌های پشتیبانی سازمانی با JWT + عضویت فعال + مجوز محافظت می‌شوند.
  - `app.ts` کلید پلتفرم env را به auth-guard می‌دهد.
- تست‌های مرز کلید: کلید معتبر بدون JWT → ۲۰۰؛ بدون کلید/کلید غلط → ۴۰۱؛ تیکت پشتیبانی بدون JWT → ۴۰۱، عضو owner → ۲۰۱/۲۰۰، سازمان غیرعضو → ۴۰۳.
- مستند `docs/security/auth-rbac.md` به‌روزرسانی شد. `pnpm typecheck`، `pnpm lint` (۰ خطا) و کل تست‌های `@jip/api` (۶۵۲ pass، ۲۵ skip) محلی سبز شدند.
- محدودیت صادقانه: این پوشش خودکار self-review است؛ بازبینی امنیتی مستقل انسانی و pentest بیرونی هنوز باز است.
