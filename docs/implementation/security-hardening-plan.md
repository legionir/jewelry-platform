# پلن رفع شکاف‌های احراز هویت و اعتماد به هدرها (Security Hardening Plan)

تاریخ: 2026-12-22
دامنه: `apps/api`، شش اپ Angular در `apps/*-web`، `packages/database`

این سند موارد «مشابه» با مشکل احراز هویت را جمع کرده: هر جایی که یک قابلیت امنیتی **تعریف شده ولی به مسیر واقعی وصل نشده**، یا **اعتماد به ورودی کاربر جایگزین بررسی واقعی شده**. هر مورد با شاهد فایل/خط آمده و بعد فازبندی و معیار پذیرش.

---

## 1. خلاصه اجرایی

| # | مورد | شدت | وضعیت |
|---|---|---|---|
| F1 | JWT صادر می‌شود ولی هیچ‌جا verify نمی‌شود؛ routeها به هدر `x-user-id` اعتماد می‌کنند | بحرانی | باز |
| F2 | نقش کاربر از هدر `x-role` خوانده می‌شود (بدون امضا) | بحرانی | باز |
| F3 | هیچ صفحه/مسیر ورودی در شش اپ فرانت نیست؛ شناسه سازمان و کاربر دمو در کد هاردکد شده | بحرانی | باز |
| F4 | کلید پلتفرم ادمین: fallback `dev-platform-key` در بک‌اند و همان مقدار در فرانت | بالا | باز |
| F5 | `x-consumer-key` هر رشته دلخواه ≥۴ کاراکتر را می‌پذیرد | متوسط | باز |
| F6 | permission guard فرانت فقط از localStorage می‌خواند و پیش‌فرض `owner` است | بالا | باز |
| F7 | ۱۰۰ ریپازیتوری در `routes/index.ts` همه InMemory هستند؛ Kysely فقط برای ۴ کانتکست نوشته شده و وصل نشده | بحرانی (داده) | باز |
| F8 | `createDb()` هیچ‌جا در `apps/api` صدا زده نمی‌شود؛ migrationها بدون اجراکننده | بالا | باز |
| F9 | `/readyz` همیشه 503 چون هیچ dependency probe ثبت نشده | متوسط | باز |
| F10 | SMS همیشه Fake و کد OTP در کنسول لاگ می‌شود | بالا (dev) / بحرانی (prod) | باز |
| F11 | درگاه پرداخت billing همیشه `FakePaymentGateway` است | بالا | باز |
| F12 | session/OTP/credential در حافظه‌اند؛ با ری‌استارت پاک می‌شوند | متوسط | باز |

---

## 2. شواهد هر مورد

### F1 — JWT بدون اعمال
- `apps/api/src/contexts/identity/domain/jwt.ts`: `issueAccessToken` و `verifyAccessToken` پیاده شده‌اند.
- `verifyAccessToken` فقط در `identity-flow.test.ts` و `jwt.test.ts` استفاده شده. در کل `apps/api/src` هیچ `preHandler` یا hook احراز هویتی وجود ندارد (grep روی `preHandler` = صفر نتیجه).
- هیچ routeی هدر `Authorization` را نمی‌خواند. تنها ارجاع‌ها: `plugins/logging.ts:17` (redact) و `plugins/swagger.ts:34` (توضیح placeholder).
- ۱۱ فایل route صریحاً می‌گویند «در فاز P3.10 با auth guard واقعی جایگزین می‌شود»؛ از جمله:
  - `contexts/audit/presentation/audit.routes.ts:10`
  - `contexts/keifi/presentation/keifi.routes.ts:11`
  - `contexts/compliance/presentation/compliance.routes.ts:11`
  - `contexts/import/presentation/import.routes.ts:10`
  - `contexts/memberships/presentation/membership.routes.ts:10`
  - `contexts/financial-accounting/presentation/financial.routes.ts:40`
- `identity.routes.ts:82` (`userIdOf`) هم `x-user-id` را بدون بررسی برمی‌دارد.
- تست زنده (۲۰۲۶-۱۲-۲۲): `POST /auth/otp/request` → 200، `POST /auth/otp/verify` → 200 با `accessToken`؛ ولی همان توکن هیچ‌جا مصرف نمی‌شود و درخواست بدون هیچ توکنی به routeهای کسب‌وکار جواب می‌گیرد.

### F2 — نقش از هدر `x-role`
- `contexts/authorization/presentation/authorization.routes.ts:4-5`: کامنت صریح «Interim caller identity: x-role header ... until the membership/session integration lands».
- همان فایل خطوط ۵۵–۶۱: `roleOf()` مقدار هدر را می‌خواند و فقط در برابر لیست ثابت اعتبارسنجی می‌کند؛ هیچ امضا/توکنی ندارد. یعنی هر کسی می‌تواند `x-role: owner` بفرستد.
- `authorization.routes.ts:57,61` پیام خطا هم می‌گوید «موقت».

### F3 — فرانت بدون ورود، شناسه‌های دمو هاردکد
- در هیچ‌یک از شش اپ `app.routes.ts` مسیر یا کامپوننت login/otp نیست (بررسی شد: `apps/{consumer,keifi,manufacturer,platform-admin,retailer,wholesaler}-web/src/app/app.routes.ts`).
- `SessionService` با fallback هاردکد:
  - `apps/manufacturer-web/src/app/core/session.service.ts`: org `11111111-...`، actor `77777777-...`
  - `apps/retailer-web/src/app/core/session.service.ts`: org `22222222-...`، actor `77777777-...`
  - `apps/wholesaler-web/src/app/core/session.service.ts`: org `33333333-...`، actor `77777777-...`
  - `apps/keifi-web/src/app/core/session.service.ts`: org `66666666-...`، user `77777777-...`
- `apps/consumer-web/src/app/core/consumer-session.service.ts:44`: org پیش‌فرض `22222222-...` و `consumerKey` تصادفی `guest-...`.
- `apps/platform-admin-web/src/app/core/platform-api.service.ts:78`: `platformKey` پیش‌فرض `'dev-platform-key'`.
- هیچ‌جا در فرانت `Authorization`/`Bearer`/`accessToken`/`refreshToken` وجود ندارد (grep روی همه اپ‌ها = صفر).
- `apps/*/src/environments/environment.ts`: `apiBaseUrl: 'http://localhost:3000'` در هر شش اپ (بدون تفکیک محیط).

### F4 — کلید پلتفرم ادمین
- `apps/api/src/routes/index.ts:431`: `platformKey: process.env.PLATFORM_ADMIN_KEY ?? 'dev-platform-key'` — اگر env نباشد، مقدار پیش‌فرض شناخته‌شده فعال می‌شود.
- `apps/platform-admin-web/src/app/core/platform-api.service.ts:78`: همان مقدار در باندل فرانت هاردکد است.
- `env.example` هیچ متغیر `PLATFORM_ADMIN_KEY` ندارد و `.env` هم آن را ندارد؛ یعنی عملاً روی همین مقدار پیش‌فرض کار می‌کند.

### F5 — کلید مصرف‌کننده
- `contexts/consumer-discovery/presentation/discovery.routes.ts:26-34`: فقط وجود هدر `x-consumer-key` را چک می‌کند؛ هر مقداری پذیرفته می‌شود.
- `apps/consumer-web/src/app/core/consumer-session.service.ts:31`: کلید `guest-<random><timestamp>` را در مرورگر می‌سازد.

### F6 — permission guard سمت کلاینت
- `apps/retailer-web/src/app/core/permission.guard.ts:63-75`: نقش از `localStorage['retailer.role']` خوانده می‌شود و اگر نبود `'owner'` برمی‌گردد.
- `permissionGuard` فقط `service.can()` را چک می‌کند؛ هیچ فراخوانی به API برای گرفتن نقش واقعی یا permissionها نیست.
- همین الگو در بقیه اپ‌ها هم تکرار شده (grep روی `permission.guard` در ۲۹ نقطه).

### F7 — همه‌چیز InMemory
- `apps/api/src/routes/index.ts`: ۱۰۰ بار `new InMemory...` (شمارش مستقیم روی فایل). از جمله audit، outbox، billing، catalog، parties، documents، production، procurement، sales، pricing، inventory، keifi، ops، notifications.
- فقط چهار کانتکست پیاده‌سازی Kysely دارند: `audit`، `identity`، `memberships`، `outbox` (grep روی `createKysely`).
- هیچ‌کدام از آن‌ها در `routes/index.ts` استفاده نشده‌اند؛ فقط در تست‌ها یا export شده‌اند.
- `packages/database/src/migrations/` شامل ۳۱ migration و `rls.ts` است، ولی `runMigrations` فقط در تست `rls.test.ts` صدا زده می‌شود.

### F8 — اتصال پایگاه‌داده
- `packages/database/src/client.ts`: `createDb()` تعریف شده.
- در کل `apps/api/src` هیچ فراخوانی `createDb(` وجود ندارد (grep = صفر).
- `docs/runbooks/deploy.md:6` به `src/scripts/migrate.ts` ارجاع می‌دهد که در مخزن وجود ندارد (فایل‌های `*migrate*` فقط `runner.ts` و تست هستند).
- `apps/api/src/env.ts` متغیرهای `DATABASE_URL`/`REDIS_URL`/`S3_ENDPOINT` را validate می‌کند ولی هیچ‌جا برای اتصال استفاده نمی‌شوند.

### F9 — readiness
- `apps/api/src/routes/health.ts:17`: `registerDependencyProbe` تعریف شده ولی هیچ‌جا صدا زده نمی‌شود (grep = فقط خود تعریف).
- نتیجه: `GET /readyz` همیشه 503 برمی‌گرداند (تست زنده: 503).
- `docs/implementation/health-endpoints.md` از `/healthz` و `/readyz` می‌گوید؛ `GET /ops/readyz` هم 404 است چون مسیر ops جدا است (`ops.routes.ts:75` فقط `/ops/health` دارد).

### F10 — SMS جعلی
- `contexts/identity/infrastructure/sms-provider.ts:43-46`: `createSmsProvider()` همیشه `FakeSmsProvider` برمی‌گرداند و کامنت می‌گوید «در فازهای بعدی بر اساس env».
- `FakeSmsProvider.sendOtp` کد را با `console.info` چاپ می‌کند (خط ۲۳). تست زنده: کد `351381` در لاگ background task دیده شد.
- `routes/index.ts:511` هم مستقیم `new FakeSmsProvider()` می‌سازد، نه از factory.
- `env.example` متغیرهای `SMS_PROVIDER` و ... را دارد ولی `apps/api` از آن‌ها استفاده نمی‌کند (فقط `contexts/compliance/infrastructure/adapter-factory.ts`).

### F11 — پرداخت جعلی
- `routes/index.ts:255`: `paymentGateway: new FakePaymentGateway()`.
- `contexts/billing/infrastructure/fake-payment-gateway.ts`: هیچ تماس شبکه‌ای ندارد؛ `refund` هم no-op است.

### F12 — نشست‌های در حافظه
- `routes/index.ts:506-516`: `InMemoryOtpRepository`، `InMemoryUserRepository`، `InMemorySessionRepository`، `InMemoryCredentialRepository` برای identity.
- با ری‌استارت API همه OTPها، کاربران و refresh tokenها از بین می‌روند؛ در نتیجه لاگین‌ها باطل می‌شوند.

---

## 3. فازبندی و ترتیب اجرا

### فاز ۰ — بستن دسترسی باز (فوری، بدون تغییر معماری)
هدف: هیچ درخواست بدون توکن معتبر به routeهای کسب‌وکار نرسد.

1. افزودن `plugins/auth-guard.ts` در `apps/api/src/plugins/`:
   - `registerAuthGuard(app, { jwtSecret })` با `addHook('preHandler', ...)`.
   - خواندن `Authorization: Bearer <token>`، فراخوانی `verifyAccessToken(token, jwtSecret)`.
   - در صورت نبود/نامعتبر بودن: `401` با بدنه استاندارد `{error:{code:'UNAUTHENTICATED', message}}`.
   - در صورت معتبر بودن: `request.user = { id: claims.sub, phone: claims.phone }` (augment `FastifyRequest`).
2. فهرست مسیرهای عمومی (بدون توکن) در همان فایل به‌صورت صریح:
   - `/healthz`، `/readyz`، `/ops/health`، `/auth/otp/request`، `/auth/otp/verify`، `/auth/refresh`، `/catalog/public/*`، `/discovery/*`، `/docs/*`
   - هر چیز دیگری پیش‌فرض محافظت‌شده است (allowlist، نه denylist).
3. جایگزینی خواندن `x-user-id` در routeها با `request.user.id`:
   - حداقل فایل‌های دارای `x-user-id`: `audit.routes.ts`، `compliance.routes.ts`، `keifi.routes.ts`، `membership.routes.ts`، `outbox.routes.ts`، `pricing.routes.ts`، `identity.routes.ts` (`userIdOf`).
   - برای سازگاری موقت می‌توان ابتدا `request.user.id ?? header` را برگرداند، ولی در پایان فاز هدر باید حذف شود.
4. `x-organization-id` باید با عضویت کاربر در آن سازمان تطبیق داده شود:
   - در `plugins/tenant-context.ts` یا یک hook جدید: بررسی `membershipRepository.findByUserAndOrg(userId, orgId)`.
   - در نبود عضویت: `403`.
5. تست: برای هر route حساس یک تست منفی (بدون توکن → 401، توکن کاربر دیگر → 403) اضافه شود.

معیار پذیرش فاز ۰:
- `curl http://localhost:3000/purchase-orders` بدون توکن → 401.
- با توکن معتبر از `/auth/otp/verify` → پاسخ قبلی (200/400 منطقی).
- تست‌های موجود با یک helper که توکن می‌سازد سبز بمانند.

### فاز ۱ — نقش واقعی به‌جای `x-role`
1. `authorization.routes.ts`: حذف `roleOf(request)` از هدر. نقش از membership کاربر در سازمان خوانده شود (`membershipRepository` یا `roleRepository`).
2. `role-permissions` باید از `InMemoryRolePermissionRepository` به Kysely یا حداقل منبع واحد منتقل شود.
3. تست: درخواست با `x-role: owner` ولی کاربر بدون نقش → 403.

معیار پذیرش: grep روی `x-role` در `apps/api/src` (به‌جز تست‌ها) = صفر.

### فاز ۲ — فرانت: صفحه ورود و توکن
1. ساخت یک کامپوننت/سرویس مشترک `AuthService` (یا کپی در هر اپ) با:
   - `requestOtp(phone)` → `POST /auth/otp/request`
   - `verifyOtp(phone, code)` → `POST /auth/otp/verify` و ذخیره `accessToken`/`refreshToken` در `localStorage`
   - `refresh()` → `POST /auth/refresh`
   - `logout()` → `POST /auth/logout`
2. یک `HttpInterceptor` (functional interceptor در Angular 22) که:
   - به همه درخواست‌ها `Authorization: Bearer <accessToken>` اضافه کند.
   - در 401 یک بار refresh کند و درخواست را تکرار کند؛ در صورت شکست به `/login` بفرستد.
3. مسیر `/login` در هر شش اپ + `authGuard` روی مسیرهای محافظت‌شده.
4. حذف fallbackهای هاردکد `1111/2222/3333/6666/7777` از `session.service.ts` در چهار اپ و `consumer-session.service.ts`.
5. `orgId` و `actorId` از پاسخ `/auth/me` یا از توکن گرفته شود، نه localStorage با مقدار دمو.
6. `platform-api.service.ts`: حذف `'dev-platform-key'` از باندل؛ کلید در زمان build از env تزریق شود یا ادمین آن را در صفحه تنظیمات وارد کند.

معیار پذیرش: باز کردن هر اپ بدون توکن → ریدایرکت به `/login`؛ ورود با OTP → داشبورد با داده واقعی؛ grep روی `11111111-`/`22222222-`/`33333333-`/`66666666-`/`77777777-` در `apps/*/src` = صفر.

### فاز ۳ — اتصال پایگاه‌داده واقعی
1. ساخت `apps/api/src/db.ts` که `createDb({ databaseUrl: env.DATABASE_URL })` را صدا بزند و در `buildApp` تزریق شود.
2. ساخت اسکریپت `apps/api/src/scripts/migrate.ts` که `runMigrations(db, migrations)` را اجرا کند و به `package.json` به‌عنوان `"migrate": "tsx src/scripts/migrate.ts"` اضافه شود (رفع ارجاع deploy.md).
3. جایگزینی تدریجی `new InMemory...` با `createKysely...` برای کانتکست‌هایی که پیاده‌سازی دارند:
   - `audit`، `identity`، `memberships`، `outbox` (اولویت اول چون Kysely دارند).
4. برای بقیه کانتکست‌ها: یا پیاده‌سازی Kysely اضافه شود یا در `routes/index.ts` یک factory با انتخاب بر اساس `NODE_ENV`/env ساخته شود تا مسیر production هرگز InMemory نباشد.
5. `registerDependencyProbe` برای `db`، `redis`، `s3` در `main.ts` ثبت شود تا `/readyz` معنی‌دار شود.

معیار پذیرش: با Postgres بالا، `GET /readyz` → 200 با `checks.db.status = 'up'`؛ بعد از ری‌استارت API، کاربر و نشست باقی بماند؛ `pnpm --filter @jip/api migrate` کار کند.

### فاز ۴ — ارائه‌دهنده‌های واقعی و پیکربندی
1. `createSmsProvider()` بر اساس `SMS_PROVIDER` تصمیم بگیرد؛ در `production` اگر `fake` بود، fail-fast در boot.
2. `FakeSmsProvider` در `NODE_ENV=production` کد را لاگ نکند (یا کلاً استفاده نشود).
3. `billing` هم از factory adapter استفاده کند، نه `new FakePaymentGateway()` مستقیم.
4. `PLATFORM_ADMIN_KEY` به `env.ts` به‌عنوان متغیر الزامی اضافه شود (بدون fallback در production) و به `env.example` اضافه شود.
5. `x-consumer-key` اعتبارسنجی شود (فرمت/امضا یا حداقل ثبت و rate-limit به‌ازای کلید).

معیار پذیرش: `NODE_ENV=production SMS_PROVIDER=fake` → boot با خطای واضح متوقف شود؛ grep روی `dev-platform-key` در `apps/` = صفر.

---

## 4. ریسک‌ها و نکات اجرا

- **شکستن تست‌های موجود:** ۶۶ فایل تست در `apps/api/src` به هدرهای `x-user-id`/`x-organization-id` وابسته‌اند. راهکار: یک helper تست (`buildAuthHeaders(userId, orgId)`) که توکن واقعی با `issueAccessToken` می‌سازد و در تست‌ها جایگزین هدر خام می‌شود. این کار در فاز ۰ انجام شود تا بقیه فازها روی پایه سبز پیش برود.
- **allowlist مسیرهای عمومی:** باید با دقت ساخته شود؛ اگر مسیری از قلم بیفتد، فرانت آن را 401 می‌گیرد. پیشنهاد: ابتدا حالت «گزارش» (log-only) به‌مدت یک اجرا، سپس اجبار.
- **CORS:** `CORS_ORIGINS` در `.env` باید هر دو `localhost` و `127.0.0.1` را داشته باشد (این مورد در ۲۰۲۶-۱۲-۲۲ اصلاح شد). در production باید فقط دامنه‌های واقعی بمانند.
- **ترتیب فازها:** فاز ۰ و ۱ بک‌اند باید قبل از فاز ۲ فرانت تمام شوند، وگرنه فرانت به API قفل‌شده وصل می‌شود.
- **پوشش تست:** برای هر فاز حداقل یک تست منفی (بدون توکن، توکن منقضی، توکن کاربر دیگر) اضافه شود.

---

## 5. چک‌لیست نهایی پیش از production

- [ ] هیچ route کسب‌وکاری بدون توکن جواب نمی‌دهد (تست خودکار روی همه routeها).
- [ ] `x-user-id`، `x-role`، `x-platform-key` به‌عنوان منبع هویت حذف شده‌اند.
- [ ] هر شش اپ صفحه ورود دارند و توکن را در interceptor می‌فرستند.
- [ ] هیچ UUID دمو یا کلید پیش‌فرض در باندل فرانت نیست.
- [ ] `DATABASE_URL` واقعاً وصل است و migrationها اجرا شده‌اند.
- [ ] `/readyz` وضعیت واقعی db/redis/s3 را برمی‌گرداند.
- [ ] `SMS_PROVIDER` و `PAYMENT_PROVIDER` در production واقعی هستند یا boot fail-fast می‌دهد.
- [ ] `PLATFORM_ADMIN_KEY` از env می‌آید و در `env.example` مستند شده است.

---

## 6. وضعیت اجرا (۲۰۲۶-۱۲-۲۲)

| فاز | وضعیت | چه شد |
|---|---|---|
| ۰ — auth guard | انجام شد | plugins/auth-guard.ts + allowlist + جایگزینی x-user-id با equest.user.id در ۷ فایل route؛ ۴۰۱ بدون توکن، ۲۰۰ با توکن |
| ۱ — نقش واقعی | انجام شد | x-role حذف شد؛ oleResolver از عضویت واقعی می‌خواند؛ GET /me/memberships اضافه شد |
| ۲ — فرانت | انجام شد | AuthService + LoginComponent + uthGuard در هر شش اپ؛ حذف UUIDهای دمو و dev-platform-key؛ permission guard fail-closed |
| ۳ — پایگاه‌داده | انجام شد | دیتابیس jip ساخته شد، ۳۱ migration اعمال شد (۹۸ جدول)؛ scripts/migrate.ts + pnpm --filter @jip/api migrate؛ audit/outbox/identity/memberships روی Kysely؛ probeهای /readyz |
| ۴ — ارائه‌دهنده‌ها | انجام شد | createSmsProvider و createPaymentGateway بر اساس env؛ fail-fast در production با fake؛ PLATFORM_ADMIN_KEY در env و env.example؛ اعتبارسنجی قالب x-consumer-key |

### باگ‌های migration که در مسیر رفع شد
-  04_catalog: RLS روی ariants به ستون ناموجود organization_id ارجاع می‌داد → به enableChildRls از طریق skus تغییر کرد.
-  05_network: نام تنظیم با bind parameter در CREATE POLICY درج می‌شد (PG پارامتر نمی‌پذیرد) → با sql.raw ثابت شد.
- otp.repository: eb('attempts') + 1 در Kysely تایپ‌نادرست داشت → sql<number>... + 1</number>`.

### باقی‌مانده
- redis و s3 در /readyz پایین‌اند چون Docker Desktop در این محیط اجرا نیست؛ با pnpm start:infra بالا می‌آیند.
- بقیه کانتکست‌ها (catalog، pricing، inventory، keifi، ...) هنوز InMemory هستند؛ Kysely فقط برای چهار کانتکست بالا وصل شد.
- FakeSmsProvider در dev کد را در کنسول لاگ می‌کند (در production مسدود است).

### تکمیل ۲۰۲۶-۱۲-۲۲ — رفع ۴۰۰ روی /admin/* و همه endpointهای سازمانی

**علت ریشه‌ای:** کاربری که با OTP وارد می‌شد هیچ عضویتی در هیچ سازمانی نداشت (/me/memberships → [])، پس فرانت هدر x-organization-id نمی‌فرستاد و هر route با orgOf() پاسخ ۴۰۰ TENANT_REQUIRED می‌داد. این فقط ادمین را نمی‌زد: /purchase-orders و /api/v1/keifi/pos/transactions هم ۴۰۰ می‌دادند.

**رفع‌ها:**
- erify-otp.ts + identity.routes.ts + outes/index.ts: هوک provisionNewUser — اگر کاربر هیچ عضویتی نداشت، یک سازمان شخصی (personal-<4 رقم آخر شماره>) و عضویت owner ساخته می‌شود. در DB واقعی تست شد.
- memberships/infrastructure/kysely.repositories.ts: listByUser اضافه شد (قبلاً فقط نسخه in-memory داشت، پس /me/memberships در production همیشه خالی بود).
- platform-admin-web/platform-api.service.ts: setOrganizationId به‌جای .set() روی signal محاسباتی، uth.setOrganization() را صدا می‌زند.

**تست زنده (org + توکن + کلید پلتفرم):** /admin/tenants، /admin/support/tickets، /admin/providers، /admin/audit، /purchase-orders، /api/v1/keifi/pos/transactions همگی ۲۰۰.
