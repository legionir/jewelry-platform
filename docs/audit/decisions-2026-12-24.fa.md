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

## D-49 — تکمیل ۰.۶ در مخزن: پنجرهٔ چرخش JWT و امضای اسناد + رانبوک
- `JWT_PREVIOUS_SECRET` / `DOCUMENT_SIGNING_PREVIOUS_SECRET` (≥۳۲ کاراکتر، optional) در `apps/api/src/env.ts`؛ در production فقط secret جاری الزامی است.
- `verifyAccessToken(token, secret, now, previousSecret?)` در `apps/api/src/contexts/identity/domain/jwt.ts` امضای secret قبلی را هم در پنجرهٔ چرخش می‌پذیرد؛ `AuthGuardOptions.previousJwtSecret` و پاس‌دادن از `app.ts`.
- `LocalFileService`/`LocalDocumentStorage` هر دو secret را در `verifySignature` می‌سنجند تا لینک‌های امضاشده پیش از چرخش باطل نشوند.
- تست‌ها: `jwt.test.ts` (۶)، `env.test.ts` (۶)، `file-service.rotation.test.ts` (۱). رانبوک: `docs/runbooks/key-rotation.md` (همپوشانی ≥۱۵ دقیقه برای JWT/امضای سند، `PLATFORM_ADMIN_KEY` بدون همپوشانی).
- شاهد CI: commit کد `0d8ef599a38fa76125bf10f40293b0ae759b60f9`، run `51550042524` هر ۴ job سبز.
- ⛔ باقی: چرخش واقعی کلیدها روی محیط عملیاتی (خارج از مخزن) و تنظیم previous secretها در محیط واقعی.

## D-50 — تکمیل ۰.۷ در مخزن و شاهد Redis واقعی در CI
- `apps/api/src/infrastructure/redis-client.ts`: کلاینت حداقلی RESP2 روی `node:net` بدون وابستگی جدید (connect/AUTH/command/close).
- `RedisRateLimiter` در `rate-limit.ts` با اسکریپت اتمیک Lua (`INCR` + `PEXPIRE` در اولین درخواست + `PTTL`) روی کلید `ratelimit:<ip>`؛ `RateLimiter` مشترک با نسخهٔ in-memory؛ `observability.ts` محدودکنندهٔ تزریقی و `await` را می‌پذیرد.
- `env.ts`: `RATE_LIMIT_BACKEND` (`memory` پیش‌فرض | `redis`)؛ `app.ts` در حالت redis اتصال می‌سازد، با `onClose` می‌بندد و به observability می‌دهد.
- تست‌ها: `redis-rate-limit.test.ts` (سهمیهٔ مشترک ۲ نمونه: `[true,true,true,false]` و جد‌بودن IP دیگر)، `redis-client.test.ts` (framing RESP2 EVAL → `[3,59000]`)، و `redis.shared.integration.test.ts` روی سرویس واقعی `redis:7-alpine` در workflow جدید `.github/workflows/redis-integration.yml` (دو اتصال مستقل = دو نمونه).
- شاهد CI: commit `2e4afee84a529137426181d4a18592a14a6ddde1` run `51554944523` هر ۴ job سبز؛ commit `bcc80c61aaf10be9460ede5e4d719c731ae36e64` CI run `51555273542` هر ۴ job سبز و Redis integration run `51555273571` سبز.
- صداقت دامنه: شاهد Redis واقعی برای **یک سرور Redis با دو اتصال مستقل** در CI است. استقرار چندنمونه‌ای/کلاستر واقعی Redis در محیط عملیاتی، و rate-limit سراسری/per-route خودِ `@fastify/rate-limit` (که هنوز in-memory است) ⛔ باقی است.
