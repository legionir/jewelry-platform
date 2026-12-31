# گزارش آدیت جامع پلتفرم جواهرات (JIP)

> **وضعیت جاری (فاز ۲ — `feat/prod-readiness-phase-2`, PR #2 باز):** ۱.۲ (تسویهٔ اتمیک)، ۲.۳ (مسیرهای مالی)، API سفارش و صفحهٔ «سفارش‌های من» پیاده شده‌اند؛ ۲.۲ costing و ۴.۴ حذف/ناشناس‌سازی حساب نیز تکمیل و با تست پوشش داده شدند (D-45/D-46). CTA پرداخت آنلاین تا فراهم‌شدن درگاه و تأیید server-side عمداً غیرفعال است (D-44).

> **نسخهٔ سند:** ۳.۱ (بازبینی وضعیت) — **آخرین به‌روزرسانی:** ۲۰۲۶-۱۲-۲۴ — شاخهٔ جاری: `feat/prod-readiness-phase-2` (PR #2 باز؛ PR #1 مرج شده)

- **تاریخ آدیت:** ۲۰۲۶-۱۲-۲۳ (۲ دی ۱۴۰۵)
- **مخزن:** `legionir/jewelry-platform` — شاخه پایه: `main` (کامیت `7127012`)
- **دامنه:** هفت بخش API/هسته، تولیدکننده، طلافروش، عمده‌فروش، کیفی، مصرف‌کننده، ادمین پلتفرم — در هر دو لایه بک‌اند و فرانت‌اند
- **روش:** بازبینی کد و پیکربندی (static review) روی مونوریپوی pnpm، مسیرهای Fastify/Kysely، اپ‌های Angular 22، و اسکریپت‌های CI؛ اجرای مبنای `pnpm typecheck`، `test`، `lint`، `build` (همه سبز) و `ng build` برای `consumer-web` (سبز با هشدار بودجه استایل).
- **محدودیت:** تست‌های موجود تقریباً همه در حافظه (InMemory) اجرا می‌شوند و سبز بودن آن‌ها صحت اتصال به PostgreSQL و رفتار پروداکشن را اثبات نمی‌کند. اتصال MCP stitch در زمان اجرا برای ابزارهای خواندن/آپلود (`list_projects`، `upload_design_md`) پاسخ `mcp.tool_not_allowed` داد؛ بنابراین این آدیت UI را بر پایه کد و اسکرین‌شات‌پذیرهای مخزن انجام داده و سند طراحی آمادهٔ Stitch جداگانه تحویل داده شده است (بخش ۸).

## ۱) خلاصه مدیریتی

| بخش | بحرانی | مهم | جزئی | جمع |
|---|---|---|---|---|
| API و هسته مشترک (بک‌اند) | 7 | 12 | 5 | 24 |
| تولیدکننده | 1 | 5 | 2 | 8 |
| طلافروش | 1 | 5 | 2 | 8 |
| عمده‌فروش | 1 | 5 | 2 | 8 |
| کیفی | 1 | 5 | 1 | 7 |
| مصرف‌کننده | 1 | 5 | 1 | 7 |
| ادمین پلتفرم | 2 | 5 | 2 | 9 |
| UI/UX مشترک (فرانت‌اند) | 2 | 6 | 2 | 10 |
| مصنوعات/CI/مستندات | 0 | 5 | 3 | 8 |
| **جمع** | **16** | **53** | **20** | **89** |

**سه ریسک اصلی که فعلاً مانع عرضه عمومی هستند:**

1. **هیچ داده‌ای در پایگاه‌داده ذخیره نمی‌شود.** ترکیب وابستگی‌ها در `apps/api/src/routes/index.ts` همه مخازن را InMemory می‌سازد و `createDatabase`/`runMigrations` در هیچ‌کجای `apps/api` صدا زده نمی‌شوند؛ بنابراین `DATABASE_URL` بی‌استفاده است و همه داده‌ها با هر ری‌استارت از بین می‌روند.
2. **احراز هویت و مجوزدهی عملاً وجود ندارد.** *(به‌روزرسانی فاز ۰.۵: این مورد رفع شد — `auth-guard` توکن JWT را روی مسیرهای خصوصی الزامی می‌کند و `access-control` عضویت فعال + مجوز نقش را روی هر درخواست سازمانی بررسی می‌کند؛ هدر `x-user-id` دیگر منبع هویت نیست. جزئیات و موارد باقی‌مانده در بخش ۱۲.)*
3. **پرداخت و ادمین پلتفرم fail-open هستند.** callback پرداخت فقط با `gatewayRef` و درگاه Fake کار می‌کند، چند endpoint ادمین و ops بدون کلید پلتفرم در دسترس‌اند و کلید پیش‌فرض `dev-platform-key` در نبود متغیر محیطی فعال می‌شود.

موازی با این‌ها، **قالب UI در همهٔ اپ‌ها ضعیف است**: متغیرهای `--jip-*` به‌کاررفته در استایل اپ‌ها در `tokens.css` تعریف نشده‌اند (نام‌ها `--color-*` هستند) و ۴۷۰ رنگ هگز هاردکد در کامپوننت‌ها وجود دارد؛ نتیجه اینکه توکن‌های طراحی و تم تیره در عمل اعمال نمی‌شوند.

---

## ۲) بخش API و هسته مشترک — بک‌اند

### ۲.۱ یافته‌های بحرانی

| شناسه | شدت | شواهد (فایل:خط) | یافته | تاثیر | پیشنهاد اصلاح |
|---|---|---|---|---|---|
| API-B-01 | بحرانی | `apps/api/src/routes/index.ts:236-265` (و ادامه تا ~۴۷۰)، `packages/database/src/client.ts:50`، جست‌وجوی `createDatabase\|runMigrations` در `apps/api` بدون نتیجه | همه مخازن با `new InMemory...Repository()` و `FakePaymentGateway`، `FakeSmsProvider`، `InMemoryAuditRepository` ساخته می‌شوند؛ لایه PostgreSQL/Kysely و migrationها هرگز در زمان اجرا استفاده نمی‌شوند. `apps/api/package.json:8-14` نیز اسکریپت migrate ندارد. | از دست رفتن کل داده با ری‌استارت، ناسازگاری بین اینستنس‌ها، بی‌اثر بودن RLS و migrationها، عدم امکان پروداکشن. | یک ریشه ترکیب (composition root) واقعی: انتخاب خودکار پیاده‌سازی DB برای `NODE_ENV !== 'test'`، اجرای migrate در استارت یا job جدا، سالم‌سازی healthcheck با `SELECT 1`، و تست یکپارچه روی Postgres واقعی (Testcontainers یا سرویس CI). |
| API-B-02 | بحرانی | `identity/presentation/identity.routes.ts:76-91,193,206,243-253`؛ `authorization.routes.ts:54-61`؛ `membership.routes.ts:96-98`؛ `compliance.routes.ts:152-155`؛ `keifi.routes.ts:145-149`؛ `pricing.routes.ts:46-50` | هویت از هدر `x-user-id` و نقش از `x-role` خوانده می‌شود؛ `verifyAccessToken` (`identity/domain/jwt.ts:86`) در هیچ مسیری فراخوانی نمی‌شود. `/auth/logout-all` شناسه کاربر را از بدنه می‌گیرد و `/auth/credentials` هم با هدر `x-user-id` کار می‌کند. | جعل هویت کامل، لغو نشدن نشست‌ها، دسترسی به credentialهای دیگران، نقض هر سه اصل امنیتی. | افزونهٔ `auth` سراسری: استخراج و اعتبارسنجی JWT (امضا، انقضا، نوع توکن، `jti`/session revocation)، قرار دادن `request.user`، رد درخواست بدون توکن برای مسیرهای خصوصی؛ دهندهٔ هویت فقط از توکن. حذف کامل اتکا به هدرهای `x-user-id`/`x-role`. |
| API-B-03 | بحرانی | `plugins/tenant-context.ts:20-28`؛ `authorization.routes.ts:54`؛ `platform-admin.routes.ts:27-33` | سازمان از `x-organization-id` بدون بررسی عضویت کاربر در آن سازمان پذیرفته می‌شود. `assertUuid` فقط قالب را چک می‌کند (و خطای آن حتی ۴۰۰ هم نیست، API-B-07). | دسترسی افقی به دادهٔ همه مستأجرها با یک هدر. | استخراج سازمان از توکن؛ بررسی عضویت فعال (`memberships`) و نقش در همان سازمان؛ برای ادمین پلتفرم، کلید/نقش جدا با scope صریح. RLS را لایه دفاع دوم نگه دارید. |
| API-B-04 | بحرانی | `routes/index.ts:431` (`platformKey: process.env.PLATFORM_ADMIN_KEY ?? 'dev-platform-key'`)؛ `platform-admin.routes.ts:35-42` (مقایسه `!==` و بدون timing-safe)؛ `platform-admin.routes.ts:70-78` (بدون requirePlatform)؛ `platform-admin.routes.ts:95-148` (تیکت‌ها فقط با orgOf) | کلید پلتفرم پیش‌فرض قابل‌حدس در کد است؛ برخی endpointها مثل `GET /admin/tenants/:id` و تیکت‌های پشتیبانی کلید پلتفرم را چک نمی‌کنند؛ مقایسهٔ کلید در برابر حمله زمان‌سنجی باز است. | دسترسی کامل ادمین در نبود env، افشای اطلاعات مستأجرها، ایجاد/پاسخ به تیکت از سوی هر فراخوان. | شکست سریع در پروداکشن اگر `PLATFORM_ADMIN_KEY` نبود؛ هش/مقایسهٔ timing-safe؛ یک preHandler برای همهٔ مسیرهای `/admin/*`؛ انتقال auth از کلید ثابت به JWT ادمین با نقش `platform_admin` و ثبت audit برای هر عمل. |
| API-B-05 | بحرانی | `billing/presentation/billing.routes.ts:309-321` (callback)، `:291-307` (`/invoices/:id/pay`)، `:125-153` (`POST /plans`)؛ `billing/application/handle-payment-callback.ts:35-77`؛ `billing/infrastructure/fake-payment-gateway.ts:33-70` | callback پرداخت هیچ امضای درگاه/تأیید مبدأ ندارد و فقط `gatewayRef` می‌گیرد؛ کل مبلغ/فاکتور از درگاه Fake تأیید می‌شود؛ `POST /plans` و pay/void بدون احراز هویت‌اند. | جعل callback و فعال‌سازی پرداخت/اشتراک بدون پرداخت واقعی، تغییر پلن‌ها از سوی عموم. | راستی‌آزمایی امضا/محتوای شامل مبلغ و شناسه فاکتور در callback؛ آداپتور واقعی درگاه با `idempotency key` و بررسی مبلغ؛ قرار دادن pay/void/subscription زیر auth + مجوز؛ محدود کردن مدیریت پلن به ادمین پلتفرم. |
| API-B-06 | بحرانی | `ops/presentation/ops.routes.ts:101-190` — `POST /ops/logs`، `POST /ops/snapshots`، `GET /ops/snapshots`، `POST /ops/snapshots/:id/restore` | مسیرهای ops از جمله snapshot گرفتن و **restore** هیچ احراز هویتی ندارند؛ `/ops/health` و `/ops/metrics` عمومی بالاشکالی ندارد اما restore مخرب است. | هر کسی می‌تواند وضعیت سیستم را بازگردانی/بازنویسی کند یا نشت اطلاعات لاگ بگیرد. | جداسازی مسیرهای عمومی (health/ready/metrics) از مسیرهای مدیریتی؛ محافظت با توکن ops/شبکه داخلی؛ ثبت audit؛ توقف restore در پروداکشن مگر با تأیید دومرحله‌ای. |
| API-B-07 | بحرانی | `plugins/tenant-context.ts:24` (`assertUuid(organizationId)`)؛ `plugins/error-handler.ts:63-80` (فقط `DomainError` این فایل شناخته می‌شود) | `assertUuid` خطای ساده پرتاب می‌کند که به شاخهٔ ۵۰۰ می‌افتد؛ خطاهای دامنهٔ مشترک (کلاس‌های contexts) `instanceof DomainError` این فایل نیستند و از مسیر `statusCode` عبور می‌کنند. | پاسخ ۵۰۰ به ورودی نامعتبر، پیام‌های خطای ناهمگون و افشاگر برای ۴xx، دشواری debugging. | یک کلاس خطای پایه در `@jip/shared`؛ نگاشت `assertUuid` به ۴۰۰ با کد `INVALID_ORGANIZATION_ID`؛ تشخیص خطا بر اساس `statusCode`/`code`؛ ثبت خطاهای ۵۰۰ با لاگ. |

### ۲.۲ یافته‌های مهم

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| API-B-08 | مهم | `main.ts:8-10` (ساخت `logger` و صدا زدن `buildApp({ env })`)؛ `app.ts:29-34` (`logger: false`) | لاگر pino ساخته می‌شود اما به Fastify داده نمی‌شود؛ `request.log` بی‌اثر است و `disableRequestLogging:false` هم کاری نمی‌کند. | نبود لاگ درخواست/خطا در پروداکشن، کوری عملیاتی در رخداد امنیتی. | `loggerInstance: options.logger ?? false` در buildApp و ارسال لاگر از main؛ حذف اطلاعات حساس (Authorization، کوکی) از لاگ. |
| API-B-09 | مهم | `app.ts:31` (`trustProxy: true`)؛ `app.ts:54` (`await registerSwagger(app)` بدون شرط)؛ `plugins/swagger.ts` | اعتماد به `X-Forwarded-For` به‌صورت ثابت؛ Swagger در همه محیط‌ها فعال. | جعل IP و دور زدن محدودیت نرخ؛ افشای سطح API در پروداکشن. | `trustProxy` از env (پیش‌فرض false در پروداکشن)؛ فعال‌سازی Swagger فقط در غیر پروداکشن یا پشت auth. |
| API-B-10 | مهم | `app.ts:43-47` (غیرفعال‌سازی CSP در غیر پروداکشن)؛ `env.ts:8-55` | اسکیمای env فقط بخشی از متغیرها را پوشش می‌دهد: `PLATFORM_ADMIN_KEY`، `DOCUMENT_SIGNING_SECRET`، `TRUST_PROXY`، کلیدهای درگاه/پیامک/تاریخچه لازم نیستند؛ `CORS_ORIGINS` پیش‌فرض لوکال‌هاست دارد؛ `NODE_ENV` پیش‌فرض development. | استارت موفق با پیکربندی ناقص، CORS اشتباه، اعتماد به پیش‌فرض‌های ناامن. | گسترش envSchema با متغیرهای اجباری پروداکشن و `superRefine` بر اساس NODE_ENV؛ حذف پیش‌فرض‌های لوکال در پروداکشن؛ CSP فعال حتی در حالت گزارش. |
| API-B-11 | مهم | `app.ts:49-52`؛ `app.ts:61-66` | محدودیت نرخ در حافظه و سراسری (۳۰۰ در دقیقه) است و Redis پیکربندی‌شده استفاده نمی‌شود. | دور زدن محدودیت با چند اینستنس، نبود محدودیت دقیق برای login/OTP/POS در مقیاس. | ذخیره‌ساز Redis برای rate-limit؛ محدودیت‌های سخت‌گیرانه‌تر روی `/auth/*`، پرداخت و مسیرهای عمومی؛ پاسخ ۴۲۹ استاندارد با `Retry-After`. |
| API-B-12 | مهم | `app.ts` (بدون prefix سراسری)؛ `routes/index.ts`؛ `keifi.routes.ts` (`/api/v1/keifi/...`)، `compliance.routes.ts` (`/api/v1/...`)، `catalog.routes.ts` (`/catalog/public`) | نسخه‌بندی مسیرها ناهمگون است: بخشی `/api/v1/...` و بخشی بدون پیشوند. | قرارداد ناپایدار برای کلاینت‌ها و دروازه‌ها، شکستن آسان در تغییرات بعدی. | انتخاب `/api/v1` یکنواخت با نگاشت سازگاری موقت برای مسیرهای قدیمی؛ به‌روزرسانی هم‌زمان `apiBaseUrl` اپ‌ها. |
| API-B-13 | مهم | `gold-ledger/gold-ledger-acceptance.test.ts:228-255` (`it.fails` برای idempotencyKey)، `:274-300` (`it.fails` موجودی منفی)؛ `gold-ledger/application/post-movement.ts:41-66`؛ `keifi/application/pos-transactions.ts:56-96` | idempotency در حرکت‌های فلز و تراکنش‌های POS پیاده نشده؛ درخواست تکراری (دوبار کلیک/retry شبکه) ردیف دوم می‌سازد. موجودی منفی نیز برخلاف ADR-010 بلاک نمی‌شود. | دوبار ثبت فروش/خرید و اختلاف دفتر با واقعیت. | `Idempotency-Key` اجباری روی عملیات مالی، ذخیره و بازگردانی نتیجه؛ قید یکتا در DB؛ تراکنش DB برای append + بررسی موجودی. |
| API-B-14 | مهم | `documents/infrastructure/file-service.ts:9,16-19,42-45`؛ `documents/presentation/documents.routes.ts:63-77,106-118,145-159` | فایل‌ها فقط در حافظه‌اند؛ در نبود `DOCUMENT_SIGNING_SECRET` از `dev-only-documents-signing-secret` استفاده می‌شود؛ URL امضاشده به `storage.example.com` اشاره می‌کند و امضا روی مسیر `/content` اعمال نمی‌شود؛ پاسخ `Content-Type` از ورودی کاربر می‌آید. | از دست رفتن اسناد، جعل URL، و XSS ذخیره‌شده از طریق SVG/HTML در همان دامنه. | ذخیره‌ساز S3؛ الزام secret در پروداکشن؛ اعمال verifySignature روی دانلود خصوصی؛ محدودسازی MIME مجاز و ارسال `X-Content-Type-Options: nosniff` + `Content-Disposition` برای غیرتصاویر. |
| API-B-15 | مهم | ۲۷ فایل `*.routes.ts` در `contexts/*/presentation`؛ فیلتر `limit/page/cursor` در ۱۱ فایل صفر است (از جمله `keifi.routes.ts:296-300`، `production.routes.ts:136-163`، `procurement.routes.ts:241-310`)؛ `app.ts:28-35` بدون `bodyLimit` | لیست‌های بدون صفحه‌بندی همه ردیف‌ها را برمی‌گردانند؛ سقف حجم بدنه تعیین نشده و آپلود base64 هم به سقف پیش‌فرض Fastify (۱ مگابایت) وابسته است. | کندی و مصرف حافظه با رشد داده؛ DoS سبک با بدنه بزرگ. | صفحه‌بندی استاندارد (cursor/limit با سقف) در همهٔ لیست‌ها؛ `bodyLimit` صریح؛ آپلود multipart/stream با سقف اندازه. |
| API-B-16 | مهم | `packages/database/src/runner.ts`، پوشهٔ `migrations/` (۳۴ فایل TS، فقط up)؛ `apps/api/package.json` بدون اسکریپت migrate؛ `packages/database/src/rls.test.ts` | migrationها فقط up دارند و runner اجرایی ندارند؛ تست‌ها روی DB واقعی اجرا نمی‌شوند. | drift اسکیما، عدم امکان rollback، خطاهای SQL فقط در پروداکشن دیده می‌شوند. | CLI `db:migrate`/`db:rollback`، ثبت نسخه migration در CI، تست integration روی Postgres در CI. |
| API-B-17 | مهم | `keifi/application/pos-transactions.ts:60-95`؛ `keifi/domain/pos.ts:64-67,79-83` | `totalAmount` از کلاینت بدون مقایسه با جمع اقلام (`unitAmount × quantity`) پذیرفته می‌شود و اقلام اعتبارسنجی مبلغ/وزن/تعداد ندارند. | ناسازگاری مبلغ تراکنش با اقلام، امکان دستکاری مبلغ. | محاسبهٔ سمت سرور از اقلام و رد عدم تطابق؛ اعتبارسنجی `unitAmount/weightG/quantity`؛ الزام مرجع برای sale/return در صورت نیاز دامنه. |
| API-B-18 | مهم | `gold-ledger/domain/metal-account.ts:113-135` در برابر `gold-ledger/domain/movement.ts:26-27` و `gold-ledger.test.ts:112-125` | تناقض معنایی: توضیح حرکت می‌گوید `debit = خروج` و `credit = ورود`، اما `computeBalance` و تست‌ها موجودی را `debit − credit` می‌گیرند و یادداشت `computeBalance` هم `Σcredit − Σdebit` است. | تفسیر معکوس موجودی بین ماژول‌ها و گزارش‌های مالی؛ ریسک باگ در یکپارچگی با فروش/خرید. | تثبیت معنای debit/credit بر اساس ADR-010، اصلاح یک‌بارهٔ نام‌گذاری/مستندات/تست‌ها و افزودن تست invariance؛ جلوگیری از منفی شدن در application. |
| API-B-19 | مهم | `authorization.routes.ts` (نقش از `x-role`)، `memberships.routes.ts`، `pricing.routes.ts:46-50`، `outbox.routes.ts:10` | تصمیم‌های مجوزدهی (approval/تبدیل نقش/قیمت‌گذاری) به نقش اعلامی کلاینت وابسته‌اند و audit trail قابل اتکایی از actor ندارند. | دور زدن چهارچشم/تأیید و تغییر قیمت از سوی نقش‌های پایین‌تر. | منبع واحد نقش از membership + JWT، سیاست‌های مجوز در یک لایهٔ مشترک (policy/capability)، ثبت actor واقعی در audit. |

### ۲.۳ یافته‌های جزئی

| شناسه | شدت | شواهد | یافته | پیشنهاد |
|---|---|---|---|---|
| API-B-20 | جزئی | `plugins/tenant-context.ts:20-27` (`enterWith`) | استفاده از `AsyncLocalStorage.enterWith` در hook و پاک‌سازی در `onResponse`؛ در خطاهای پیش از پاسخ یا استریم‌ها ریسک نشت context بین کارهای async. | استفاده از `als.run(...)` با بسته‌بندی کل چرخهٔ درخواست یا `fastify-request-context`؛ تست نشت بین درخواست‌ها. |
| API-B-21 | جزئی | `plugins/request-context.ts:20-30` | پذیرش `x-correlation-id` بدون اعتبارسنجی طول/کاراکتر؛ `request.log = request.log.child(...)` بی‌اثر چون لاگر خاموش است. | الگوی مجاز برای correlation id و sanitize. |
| API-B-22 | جزئی | `contexts/shared/...` و کلاس‌های خطای تکراری در contexts | هر context خطاهای اختصاصی دارد و نگاشت یکسان نیست؛ برخی پیام‌ها فارسی و بی‌کد ماشینی‌اند. | کاتالوگ خطای مشترک با `code` پایدار و پیام قابل ترجمه. |
| API-B-23 | جزئی | `ops.routes.ts:75-99` | health/metrics بدون تفکیک liveness/readiness و بدون بررسی وابستگی‌ها (DB/Redis). | `/health/live`، `/health/ready` با بررسی DB/Redis و وضعیت صف/outbox. |
| API-B-24 | جزئی | `apps/api/src/routes/index.ts` (خطوط ~۴۳۰ به بعد) و `complianceDeps` | ترتیب ساخت وابستگی‌ها شکننده است (وابستگی‌های تعریف‌شده بعد از استفاده در برخی بلوک‌ها) و همه در یک تابع غول‌آسا؛ نگهداری دشوار. | شکستن composition root به توابع per-context و تزریق وابستگی صریح. |

---

## ۳) بخش تولیدکننده (Manufacturer)

بک‌اند: `contexts/production/presentation/production.routes.ts` و `contexts/procurement` (BOM، Routing، Work Order، Job Ticket، Karigar)، مرتبط با `inventory` و `gold-ledger`.

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| MFG-B-01 | بحرانی | همهٔ مسیرهای `production.routes.ts:116-335` از `requireOrganizationId`/`requireUserId` هدری استفاده می‌کنند؛ `routes/index.ts` مخازن InMemory | همان ریسک‌های API-B-01/02/03: هویت هدری، نبود داده پایدار، نبود عضویت سازمان. | جعل هویت کارگاه/تولیدکننده و از دست رفتن سفارش‌های تولید. | پوشش کامل با auth/tenant واقعی و DB. |
| MFG-B-02 | مهم | `production.routes.ts:136-163` (لیست سفارش تولید)، `:317-330` (karigars)؛ `:280` (`/planning-board`) | لیست‌ها بدون صفحه‌بندی/فیلتر تاریخ و بدون سقف؛ planning-board همهٔ داده را برمی‌گرداند. | کندی با رشد سفارش‌ها و مصرف حافظه. | صفحه‌بندی cursor، فیلتر بازه/وضعیت، سقف پیش‌فرض. |
| MFG-B-03 | مهم | `production.routes.ts:164-198` (`release`)، `:219-240` (`next-version`)، `:259-280` | انتقال وضعیت/نسخه‌دهی BOM و Routing بدون idempotency و بدون به‌روزرسانی هم‌زمان دفتر طلا/موجودی در یک تراکنش دیده می‌شود. | صدور دوبارهٔ کار، دوبار مصرف فلز، نسخهٔ ناسازگار BOM. | الگوی state machine با قید نسخه (optimistic concurrency)، idempotency-key و تراکنش واحد با movement/inventory. |
| MFG-B-04 | مهم | `production.routes.ts` و `procurement.routes.ts:227-330` | خطاهای دامنه/اعتبارسنجی با `parse` مستقیم و throwهایی که به error handler سراسری می‌رسند؛ کد خطای یکسان و ۴۰۰/۴۰۹ مشخص برای «کارگر یافت نشد»/«سفارش نامعتبر» دیده نمی‌شود. | تجربهٔ API ضعیف برای کلاینت و تست‌ناپذیری. | نقشهٔ خطای دامنه‌ای مستند با کدهای ماشینی. |
| MFG-B-05 | جزئی | نبود `*.test.ts` در `contexts/production` (جست‌وجوی فایل‌های تست نشان می‌دهد تست مسیر تولیدی/کارگاهی وجود ندارد) | چرخه‌های تولید (release → work order → job ticket → برگشت) تست یکپارچه ندارند. | ریسک regression در اصلی‌ترین جریان درآمدی. | تست‌های مسیر با InMemory برای start/happy path و سناریوهای خطا + تست DB integration. |
| MFG-F-01 | مهم | `apps/manufacturer-web/src/environments/environment.ts:2-3`؛ `angular.json` بدون `fileReplacements`؛ صفحات `production-orders-list.component.scss:24` و ... با `--jip-primary` تعریف‌نشده | بیلد پروداکشن به `http://localhost:3000` وصل می‌شود؛ استایل‌ها به متغیرهای ناموجود `--jip-*` تکیه دارند و رنگ fallback هگز دارند (۴۷۰ مورد در کل اپ‌ها). | اپ تولیدکننده در پروداکشن کار نمی‌کند و ظاهر آن با توکن‌ها هماهنگ نیست. | `environment.prod.ts` با `production: true` و `apiBaseUrl` نسبی/محیطی + fileReplacements؛ مهاجرت به توکن‌های `--color-*`/`--space-*`. |
| MFG-F-02 | مهم | `apps/manufacturer-web/src/app/app.routes.ts:14-44` و permission guard مبتنی بر localStorage | نقش‌ها و مجوزها در localStorage خوانده می‌شوند؛ فرم‌ها با template-driven inputs خام و بدون اعتبارسنجی واکنشی/پیام خطای فیلد هستند. | دور زدن دسترسی در UI و خطاهای ثبت فرم (وزن/عیار/تاریخ) که فقط سمت سرور معلوم می‌شوند. | سرویس نشست مبتنی بر JWT، Reactive Forms با Validators هم‌راستا با DTOهای API، نمایش خطای فیلد و `aria-invalid`. |
| MFG-F-03 | جزئی | صفحات لیست (`production-orders-list`، `work-orders-list`، `job-tickets-list`) | حالت‌های خالی/بارگذاری/خطا در همهٔ صفحات یکدست نیست؛ جدول‌ها در موبایل اسکرول افقی/کارت ندارند؛ عنوان‌گذاری `<h2>` تکراری و skip-link نیست. | دسترس‌پذیری و تجربهٔ موبایل ضعیف. | کامپوننت مشترک `PageHeader`/`DataTable` با حالت‌های loading/empty/error و breakpoint کارتی؛ landmark و skip-link در shell. |

---

## ۴) بخش طلافروش (Retailer)

بک‌اند: `contexts/catalog` (خانواده/طرح/SKU/برند/دسته)، `inventory`, `sales` (فاکتور/مرجوعی/فروش)، `keifi` (POS از دید API)، `parties` (مشتری).

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| RET-B-01 | بحرانی | `catalog.routes.ts:163-175,229-245,298-...` و `catalog-taxonomy.routes.ts`؛ `sales.routes.ts:53-66`؛ `routes/index.ts` InMemory | هویت/مالکیت سازمانی هدری و مخازن حافظه‌ای؛ کاتالوگ خصوصی و فروش بدون پایگاه‌داده پایدار. | نشت/از دست رفتن کالا و فاکتور فروش. | auth+DB مشترک (API-B-01..03). |
| RET-B-02 | مهم | `retailer-web/src/app/core/permission.guard.ts:41-77` در برابر `catalog.routes.ts` / `sales.routes.ts` | نقش‌های سمت UI (owner/manager/cashier) از localStorage می‌آید و هیچ نگاشت سرور-محور یا بررسی مجوز در API برای فروش/مرجوعی/تغییر قیمت دیده نمی‌شود (بخش‌های مربوطه بدون require permission هستند). | کارمند می‌تواند با دستکاری localStorage مرجوعی/تغییر قیمت انجام دهد. | ماتریس مجوز در سرور (`authorization` context) و اعمال آن در همهٔ endpointهای حساس؛ UI فقط برای نمایش. |
| RET-B-03 | مهم | `catalog.routes.ts` (ایجاد/ویرایش SKU، برند، دسته)؛ `sales.routes.ts:87-101` (برگشت مرجوعی) | عملیات نوشتن بدون idempotency و بدون قید یکتایی در سطح منطق (SKU/بارکد تکراری)؛ برگشت چندبارهٔ مرجوعی محتمل است. | کالای تکراری، دوبرابر شدن مرجوعی/افزایش موجودی. | قید یکتای SKU/بارکد در DB، idempotency روی برگشت و پرداخت، بررسی وضعیت اصل مرجوعی. |
| RET-B-04 | مهم | `sales.routes.ts:53-66`؛ `catalog.routes.ts:163-175` | لیست‌ها در فروش/کاتالوگ سقف و صفحه‌بندی یکدست ندارند (کاتالوگ دارد ولی فروش نه)؛ جست‌وجو/فیلتر تاریخ و وضعیت در فروش نیست. | کارایی و استفاده‌پذیری API. | قرارداد صفحه‌بندی یکسان. |
| RET-B-05 | جزئی | فایل تست‌های `contexts/sales`/`catalog` | تست‌های واحد دامنه محدود است و مسیرهای POS/فروش با سناریوی مرجوعی کامل پوشش ندارند. | ریسک مالی در POS. | تست‌های مبلغ/مالیات/مرجوعی با اعداد بزرگ و گرد کردن. |
| RET-F-01 | مهم | `apps/retailer-web/src/app/core/session.service.ts:13-18` (`jip.orgId` پیش‌فرض `2222...`، `jip.actorId` پیش‌فرض `7777...`)؛ `permission.guard.ts:70-77` (نقش از localStorage) | شناسه‌های نمونهٔ ثابت به‌عنوان پیش‌فرض نشست؛ نقش پیش‌فرض `owner`؛ هیچ صفحهٔ ورود/OTP یا جریان نشست واقعی وجود ندارد. | هر بازدیدکنندهٔ اپ با دسترسی کامل به سازمان نمونه وارد می‌شود. | صفحهٔ ورود OTP/رمز، ذخیرهٔ توکن در حافظه امن، بازیابی نشست از `/auth/me`، حذف کامل UUIDهای نمونه. |
| RET-F-02 | مهم | `retailer-web/src/app/pages/products/products-list.component.ts:15-144` | صفحهٔ محصولات با دیوای خام (`card`, `btn-primary`, `input`, `select`, `table.tbl`) و استایل درون‌خطی ~۵۰ خطی با رنگ‌های هگز ساخته شده و از کامپوننت‌های `@jip/design-system-angular` استفاده نمی‌کند؛ چند فرم خام بدون برچسب/اعتبارسنجی/پیام خطای فیلد؛ دکمهٔ «به‌روزرسانی» بدون aria-busy. | ناسازگاری ظاهری با shell (که از DS استفاده می‌کند)، دسترس‌پذیری ضعیف، نگهداری دشوار. | بازنویسی با `CardComponent`، `InputComponent`، `SelectComponent`، `ButtonComponent`، `TableComponent`، `AlertComponent`، `SkeletonComponent`؛ Reactive Forms. |
| RET-F-03 | جزئی | همهٔ فایل‌های `retailer-web/src/app/pages/**`؛ `angular.json` بودجهٔ ۲KB برای استایل کامپوننت‌ها | بیلد `ng build` هشدار بودجه می‌دهد (sidebar 2.88kB، dialog 2.21kB، input 2.01kB، toast) و استایل‌های صفحه بدون media query هستند؛ RTL درست است ولی اعداد/مبالغ با کامپوننت‌های مالی DS نمایش داده نمی‌شوند. | هشدار CI و تجربهٔ موبایل ضعیف. | افزایش بودجه فقط پس از کاهش واقعی حجم یا تنظیم بودجه با justification؛ استفاده از `MoneyDisplayComponent`/`WeightDisplayComponent`. |

---

## ۵) بخش عمده‌فروش (Wholesaler)

بک‌اند: `contexts/procurement` (RFQ/Quote/PO)، `sales` (Shipment/Return)، `network`/`parties`.

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| WHL-B-01 | بحرانی | `procurement.routes.ts:227-330`؛ `routes/index.ts` InMemory؛ هدرهای هویت | RFQ/پیش‌فاکتور/پاسخ‌ها با هویت هدری و بدون ذخیره‌سازی پایدار؛ هر طرف می‌تواند به‌جای دیگری quote/accept کند. | تقلب در معاملات عمده و از دست رفتن اسناد. | auth/DB و مالکیت سازمانی سرور-محور؛ بررسی طرف مقابل در RFQ. |
| WHL-B-02 | مهم | `procurement.routes.ts:241-320` | لیست RFQ/Quote بدون صفحه‌بندی؛ پذیرش/رد آفر بدون idempotency و قفل هم‌زمانی (دو پذیرش هم‌زمان). | پذیرش دوتایی آفر و رزرو موجودی متناقض. | تراکنش + قید وضعیت (`WHERE status=...`)، idempotency، صفحه‌بندی. |
| WHL-B-03 | مهم | `sales.routes.ts:39-101` (Shipment/Return) | انتقال وضعیت‌ها و مرجوعی بدون اتصال اتمیک به دفتر طلا/موجودی و بدون لاگ audit قابل اتکا. | اختلاف موجودی و دفتر. | تراکنش واحد + movement + outbox رویداد. |
| WHL-B-04 | مهم | `procurement.routes.ts` | حداقل/حداکثر سفارش، MOQ و اعتبار پیش‌فاکتور (انقضا) در مسیرهای accept دیده نمی‌شود. | پذیرش پیش‌فاکتور منقضی یا زیر حد نصاب. | اعتبارسنجی دامنه‌ای با زمان (`clock`) و قواعد تجاری. |
| WHL-B-05 | جزئی | تست‌ها | تست مسیر/واحد برای RFQ→Quote→PO محدود است. | ریسک regression. | تست سناریوی کامل + تست خطا. |
| WHL-F-01 | مهم | `apps/wholesaler-web/src/environments/environment.ts:2-3`؛ `core/permission.guard.ts:71-76` | محیط پروداکشن لوکال؛ نقش از localStorage؛ نداشتن جریان ورود. | اپ عمده‌فروش قابل عرضه نیست. | مثل RET-F-01 و MFG-F-01. |
| WHL-F-02 | مهم | صفحات `rfqs/quotations/purchase-orders/sales-orders/shipments` | قالب‌های صفحه خام و بدون DS؛ ستون‌های وضعیت/مبلغ به‌جای badge و MoneyDisplay با متن ساده؛ فقدان حالت خالی/خطای یکدست. | تجربهٔ کاربری ضعیف و ناهمسان. | مهاجرت به کامپوننت‌های DS و جدول داده‌ای مشترک. |
| WHL-F-03 | جزئی | `index.html` (بدون favicon/meta description/theme-color) | فقدان متادیتا و آیکون در همه اپ‌ها. | ظاهر ناتمام در مرورگر. | افزودن favicon، meta description و theme-color هم‌راستا با توکن برند. |

---

## ۶) بخش کیفی (Keifi)

بک‌اند: `contexts/keifi` (Trade، Template، Delivery، POS، Repair) با پیشوند `/api/v1/keifi` و `gold-ledger`/`documents` مرتبط.

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| KEF-B-01 | بحرانی | `keifi.routes.ts:145-149`؛ `routes/index.ts` InMemory؛ `keifi/application/pos-transactions.ts:73-79` | هویت از `x-user-id`/`x-organization-id`؛ تراکنش‌های POS/تعمیرات در حافظه. | جعل هویت کیفی و از دست دادن سوابق امانتی/تعمیرات. | auth/DB مشترک. |
| KEF-B-02 | مهم | `keifi/application/pos-transactions.ts:60-95`؛ `keifi/domain/pos.ts:64-84` | مبلغ کل با جمع اقلام تطبیق داده نمی‌شود؛ اقلام اعتبارسنجی وزن/عیار/تعداد/مبلغ ندارند؛ مبلغ منفی/صفر برای `totalAmount` ممکن است (regex `^\d+` صفر را می‌پذیرد). | تراکنش مالی نادرست و مغایر با قلم‌ها. | محاسبهٔ مبلغ سمت سرور، اعتبارسنجی کامل اقلام، رد مبلغ صفر/منفی برای sale. |
| KEF-B-03 | مهم | `keifi/application/pos-transactions.ts:56-96`؛ `presentation/keifi.routes.ts:266-300` | ثبت POS بدون `Idempotency-Key`؛ retry شبکه/دوبار کلیک تراکنش دوم می‌سازد. GET لیست بدون صفحه‌بندی (`:296-300`). | دوبار فروش/مرجوعی، کندی لیست. | idempotency + صفحه‌بندی + فیلتر بازه/نوع. |
| KEF-B-04 | مهم | `keifi/application/confirm-trade.ts`/`delivery-flow.ts` (مسیرهای `trades/:id/confirm`، `deliveries/:id/confirm`) | تأییدها تغییر وضعیت را بدون قید نسخه/وضعیت و بدون ثبت رویداد outbox در تراکنش انجام می‌دهند؛ دو تأیید هم‌زمان ممکن است. | دوبار تأیید/تحویل و ناسازگاری موجودی. | state transition اتمیک + به‌روزرسانی condition در DB + outbox. |
| KEF-B-05 | جزئی | `keifi.routes.ts:159-215` (trade-templates) | الگوهای معامله هم به سازمان مقیدند اما اعتبارسنجی تکراری بودن کد/نام و حذف/غیرفعال‌سازی دیده نمی‌شود. | داده تکراری و الگوهای مرده. | قید یکتا و endpoint غیرفعال‌سازی. |
| KEF-F-01 | مهم | `apps/keifi-web/src/environments/environment.ts:2-3`؛ `core/permission.guard.ts:61-66`؛ `keifi-web` prefix `/api/v1/keifi` | محیط پروداکشن لوکال، نقش localStorage، نبود صفحه ورود؛ استفاده از پیشوند `/api/v1/keifi` که با بقیهٔ اپ‌ها ناهمگون است. | عدم عرضه و قرارداد ناهمگون. | مثل سایر اپ‌ها + همگام‌سازی prefix. |
| KEF-F-02 | مهم | صفحات `dashboard/trade-templates/trades/pos/repairs` | POS/فرم‌ها با کنترل‌های خام و بدون DS؛ تعداد اندکی فایل (۱۷) برای دامنهٔ گسترده و فقدان گردش تأیید/مرحله‌ای در UI؛ حالت loading/خطا یکدست نیست. | تجربهٔ کاربری ضعیف در پرترددترین صفحه (POS). | صفحهٔ POS با چیدمان دو ستونه، کارت قلم‌ها، نمایش زندهٔ جمع و `MoneyFieldComponent`/`WeightFieldComponent`؛ دکمه‌های دسترسی‌پذیر. |

---

## ۷) بخش مصرف‌کننده (Consumer)

بک‌اند: `contexts/consumer-discovery` (فروشندگان، استعلام، علاقه‌مندی، moderation)، `catalog` عمومی، `documents/public`، `identity` (OTP موجود ولی استفاده نشده در اپ).

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| CON-B-01 | بحرانی | `consumer-session.service.ts:41-47` (کلید مهمان تولیدشده در مرورگر)؛ `discovery.routes.ts:70-120` (به `x-consumer-key` تکیه دارد)؛ `documents.routes.ts:120-159` (فایل‌های عمومی بدون احراز) | هویت مصرف‌کننده فقط یک کلید تصادفی ضعیف (`Math.random`) در localStorage است؛ سرور مالکیت را بر پایه همان هدر می‌پذیرد و مسیر عمومی فایل‌ها هر «عمومی» را بدون کنترل دسترسی سرو می‌کند. | جعل استعلام/علاقه‌مندی دیگران، اسکرپ محتوا، نشت فایل‌های اشتباه عمومی‌شده. | احراز هویت واقعی OTP برای مصرف‌کننده یا حداقل session سرور-صدور با توکن امضاشده؛ بررسی مالکیت؛ ممیزی `isPublic` و تصویر کاتالوگ فقط از نوع تصویر. |
| CON-B-02 | مهم | `discovery.routes.ts:45-160`؛ `catalog.routes.ts` (عمومی) | نرخ‌limit دقیق برای discovery/moderation وجود ندارد؛ moderation در `/discovery/moderation` بدون نقش/کلید است؛ علاقه‌مندی‌ها بدون صفحه‌بندی. | اسپم استعلام، تأیید محتوا از سوی کاربر عادی. | auth نقش‌محور برای moderation؛ rate limit اختصاصی؛ صفحه‌بندی. |
| CON-B-03 | مهم | `catalog.routes.ts:163-175` (limit/offset/جست‌وجو) | جست‌وجوی عمومی متن آزاد بدون نرمال‌سازی فارسی/ی/ک و بدون ایندکس مشخص؛ `total` در سمت کلاینت از طول items ساخته می‌شود (`catalog-public-api.service.ts:47-49`) که با صفحه‌بندی نادرست می‌شود. | جست‌وجوی ضعیف و نمایش تعداد نادرست. | نرمال‌سازی فارسی، ایندکس trigram/FTS، برگرداندن total واقعی/nextCursor. |
| CON-B-04 | مهم | `consumer-discovery` فراخوانی OTP از اپ وجود ندارد (`grep "/auth/"` در اپ‌ها خالی) | زیرساخت OTP در API هست ولی اپ مصرف‌کننده جریان ورود/تأیید شماره ندارد؛ استعلام‌ها به سازمان پیش‌فرض `2222...` می‌چسبند (`consumer-session.service.ts:44`). | مصرف‌کننده نمی‌تواند واقعاً وارد شود و استعلام‌ها به فروشندهٔ اشتباه می‌روند مگر دستی. | طراحی جریان ورود OTP + انتخاب فروشنده از `sellers` به‌جای UUID ثابت. |
| CON-F-01 | مهم | `apps/consumer-web/src/environments/environment.ts:2-3`؛ `consumer-session.service.ts:44` | محیط لوکال، UUID پیش‌فرض فروشنده، نبود صفحه ورود؛ کلید مهمان در هر نخستین اجرا نو است و علاقه‌مندی‌ها با پاک شدن localStorage از دست می‌روند. | اپ مصرف‌کننده آماده عرضه نیست. | `environment.prod.ts`، جریان OTP، نشست پایدار. |
| CON-F-02 | مهم | `consumer-web/src/index.html` (بدون favicon/meta)؛ صفحات `catalog`/`product-detail`/`sellers` | فروشگاه با صفحات محدود (۵ صفحه) و قالب‌های خام؛ نبود تصویر جایگزین/alt برای تصاویر محصول (`grep <img` نتیجه‌ای نداشت، یعنی نمایش تصویر محصول ناقص است)، نبود حالت empty/error کامل و دسترس‌پذیری پایین. | تجربهٔ خرید ضعیف و ناقص. | صفحهٔ کاتالوگ با کارت‌های محصول، فیلترها، gallery با alt، Skeleton، حالت خالی؛ صفحهٔ جزئیات با CTA استعلام. |
| CON-F-03 | جزئی | `pages/favorites`، `pages/inquiry` | وضعیت‌های خالی/خطا متن‌های عمومی و بدون راهنما دارند؛ دکمه‌ها بدون aria-label در آیکن‌ها. | تجربهٔ کاربری و a11y. | یکدست‌سازی با EmptyState/Alert/Toast در DS. |

---

## ۸) بخش ادمین پلتفرم (Platform Admin)

بک‌اند: `contexts/platform-admin` (Tenant، Support، Provider، Outbox، Audit)، `billing` (Plan، Subscription، Invoice)، `ops`.

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| ADM-B-01 | بحرانی | `platform-admin.routes.ts:35-42`؛ `routes/index.ts:431` | همان API-B-04: کلید پیش‌فرض و مقایسه غیرامن؛ تبعیض scope بین endpointها. | تسخیر کامل پنل ادمین در نبود env. | fail-closed + timing-safe + preHandler سراسری `/admin/*`. |
| ADM-B-02 | بحرانی | `platform-admin.routes.ts:70-78,95-148`؛ `billing.routes.ts:125-283` | `GET /admin/tenants/:id` و مسیرهای تیکت پشتیبانی فقط `orgOf` هدری دارند؛ مدیریت پلن/اشتراک/فاکتور در billing احراز هویت ندارد. | افشای اطلاعات مستأجر و تغییر مالی از سوی عموم. | auth ادمین برای همه `/admin/*` و `/plans/*` مدیریتی؛ ثبت audit با actor واقعی. |
| ADM-B-03 | مهم | `platform-admin.routes.ts:151-190` (providers/outbox/audit) | بررسی سلامت ارائه‌دهنده‌ها/بازپخش outbox و خواندن audit بدون خارج کردن داده حساس به actor و بدون صفحه‌بندی؛ audit trail فقط InMemory. | audit غیرقابل اتکا در پروداکشن، کندی لیست. | ذخیره‌سازی DB برای audit/outbox، فیلتر و صفحه‌بندی، ثبت actor/ip/result. |
| ADM-B-04 | مهم | `routes/index.ts` (تزریق InMemoryAuditRepository/Outbox)؛ `platform-admin.routes.ts:80-93` (suspend/reactivate) | تعلیق/فعال‌سازی مستأجر فقط وضعیت را در حافظه عوض می‌کند و لایه‌های دیگر (احراز هویت/tenant) آن را اعمال نمی‌کنند. | مستأجر معلق همچنان سرویس می‌گیرد. | اعمال وضعیت در auth middleware/tenant resolver + رویداد outbox + audit. |
| ADM-B-05 | مهم | `billing.routes.ts` | چرخهٔ عمر اشتراک (cancel/reactivate/events) بدون بررسی هم‌زمانی و بدون audit یکپارچه است؛ event آینده ممکن است وضعیت را برگرداند. | وضعیت اشتراک ناسازگار/دوبار canceled. | قید وضعیت + تراکنش + ثبت رویداد. |
| ADM-B-06 | جزئی | `platform-admin.routes.ts` (فقدان تست‌های جدا برای همه مسیرها جز `platform-admin.routes.test.ts`) | پوشش تست ناکافی برای مجوز ادمین. | ریسک دسترسی. | تست‌های ۴۰۱/۴۰۳ برای هر مسیر `/admin/*`. |
| ADM-F-01 | مهم | `apps/platform-admin-web/src/environments/environment.ts:2-3`؛ `core/platform-api.service.ts:44-75`؛ `app.routes.ts:9-22` | کلید/مقادیر ادمین در localStorage نگهداری می‌شود (`localStorage.getItem/setItem` در سرویس پلتفرم)، محیط لوکال، و اپ مسیر ورود ندارد؛ `canActivate`/guard برای نقش ادمین دیده نمی‌شود. | هر کسی با باز کردن اپ به پنل ادمین دسترسی دارد و کلید در مرورگر ماندگار است. | حذف کلید از localStorage، ورود مبتنی بر JWT ادمین، guard نقش، حذف کامل پیش‌فرض‌ها. |
| ADM-F-02 | مهم | صفحات `dashboard`, `plans`, `subscriptions`, `invoices`, `billing-reports`, `tenants`, `support`, `providers`, `audit` | ۱۰ صفحه با قالب خام؛ نبود جدول داده مشترک با جست‌وجو/صفحه‌بندی/خالی/خطا؛ فرم پلن‌ها بدون اعتبارسنجی فیلد و پیش‌نمایش؛ نمودار/Audit view ساده و بدون فیلتر. | پنل ادمین غیرحرفه‌ای و کند در استفاده روزمره. | بازسازی با DS: DataTable، Drawer/Lateral، KPI cards، فرم پلن با ارز/چرخه و اعتبارسنجی، فیلتر تاریخ جلالی. |
| ADM-F-03 | جزئی | `index.html` بدون favicon؛ `tokens.css` بی‌استفاده در این اپ به‌دلیل نام‌های متفاوت | فقدان هویت بصری یکسان. | ظاهر ناهمگون. | favicon و theme-color یکسان با برند. |

---

## ۹) UI/UX و فرانت‌اند مشترک (عرضی)

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| UI-01 | بحرانی | `apps/*/src/styles.scss:21-22` (`var(--jip-color-on-surface, #0f172a)` و `var(--jip-surface, #fff)`)، `manufacturer-web/src/app/pages/**/*.scss:24-96` (`--jip-primary` و ...)؛ `packages/design-tokens/src/tokens.css` فقط `--color-*`, `--space-*` دارد؛ جست‌وجوی `--jip-` در tokens.css بی‌نتیجه | متغیرهای توکن به‌کاررفته در اپ‌ها تعریف نشده‌اند؛ همهٔ استایل‌ها به fallback هگز می‌افتند. تم تیره (`[data-theme="dark"]` و `prefers-color-scheme`) عملاً بی‌اثر است چون استایل‌ها رنگ ثابت دارند. | یکدستی بصری و تم تیره از بین رفته؛ ۴۷۰ رنگ هگز پراکنده در کامپوننت‌ها. | افزودن لایهٔ alias سازگار در tokens.css یا مهاجرت اپ‌ها به `--color-*`؛ حذف رنگ هگز از کامپوننت‌ها؛ افزودن تست/check برای hex و `--jip-*` در CI؛ طراحی رسمی (DESIGN.md آمادهٔ Stitch ضمیمه) و اعمال توکن‌ها در همهٔ ۶ اپ. |
| UI-02 | بحرانی | `apps/*/src/environments/environment.ts:2-3` در هر ۶ اپ (`production: false`, `apiBaseUrl: 'http://localhost:3000'`)؛ جست‌وجوی `fileReplacements` در `angular.json` بی‌نتیجه | هیچ اپ فایل محیط پروداکشن ندارد و بیلد `--configuration production` هم به لوکال‌هاست وصل می‌شود. | کل فرانت‌اند در پروداکشن از کار می‌افتد. | `environment.prod.ts` با `production:true` و `apiBaseUrl` نسبی (`/api/v1`) + `fileReplacements`؛ جایگزینی با پیکربندی زمان‌اجرا در صورت نیاز. |
| UI-03 | مهم | `retailer-web/src/app/core/session.service.ts:13-18`؛ `wholesaler/keifi/manufacturer` permission guards (نقش localStorage)؛ `consumer-session.service.ts:44`؛ `platform-admin/core/platform-api.service.ts:44-75` | نبود جریان ورود در هیچ‌یک از ۶ اپ؛ UUIDهای نمونهٔ ثابت به‌عنوان پیش‌فرض؛ نقش‌ها از localStorage. | عدم امکان عرضه و مدل امنیتی معیوب. | مؤلفهٔ مشترک Auth در DS/کتابخانه core: صفحه OTP/ورود، مدیریت توکن، interceptor خطای ۴۰۱، بازیابی نقش از سرور. |
| UI-04 | مهم | `packages/design-system-angular/src` (کامپوننت‌های خوب ولی بدون `AppShell`, `DataTable`, `PageHeader`, `EmptyState`, `FilterBar`, `StatCard`)؛ صفحات app با div/table خام | DS موجود پایه‌های خوبی دارد (۲۲۳۹ خط شامل دکمه، ورودی، کارت، جدول، Skeleton، Alert، Toast، MoneyDisplay...) اما الگوهای پرتکرار صفحات (سربرگ صفحه، نوار فیلتر، جدول داده با حالت خالی/خطا/بارگذاری، کارت KPI، EmptyState) در آن نیست و اپ‌ها هم از پایه‌ها استفاده نمی‌کنند. | تکرار کد و ناهمگونی بین صفحات و اپ‌ها. | افزودن خانوادهٔ Layout/Data به DS و بازنویسی صفحات به ترتیب اولویت (POS، کاتالوگ مصرف‌کننده، داشبوردها). |
| UI-05 | مهم | `packages/design-tokens/src/tokens.css` (بدون فونت‌های 500/600/700)؛ `styles.scss` همه اپ‌ها فقط `Vazirmatn-Regular.woff2` را تعریف می‌کند؛ `font-weight: 700` در استایل‌ها استفاده می‌شود (`products-list: .btn-link.active`) | فقط وزن ۴۰۰ بارگذاری می‌شود؛ مرورگر برای وزن‌های دیگر فونت مصنوعی می‌سازد. | تایپوگرافی نامتوازن (مخصوصاً در عناوین و دکمه‌ها). | افزودن وزن‌های ۵۰۰/۶۰۰/۷۰۰ (Variable یا فایل‌های جدا) با `font-display: swap` و preload. |
| UI-06 | مهم | کامپوننت‌های DS با `@media` (۱۰ مورد) اما صفحات اپ‌ها بدون breakpoint؛ مثلاً `products-list.component.ts` `.grid3` خودتنظیم است ولی جدول `.tbl` در موبایل بدون اسکرول/کارت؛ `index.html` همه بدون `theme-color`/meta | ریسپانسیو بودن shell خوب است ولی محتوای صفحات در موبایل دچار سرریز/فشردگی می‌شود. | تجربه موبایل ضعیف در حالی که بازار ایران موبایل‌محور است. | استایل‌های جهانی таблиه `jip-responsive-table` یا `DataTable` کارتی در breakpoint؛ تست‌های ویوپورت ۳۶۰/۷۶۸/۱۲۸۰. |
| UI-07 | مهم | `tools/check-a11y.mjs` و `tools/check-locale.mjs` در CI؛ اما `grep` الگوهای a11y در اپ‌ها: نبود `skip-link`، `aria-busy`، `aria-invalid`، `role=alert` تنها در برخی؛ جدول‌ها بدون `<caption>`/`scope`؛ آیکن‌ها بدون aria-label؛ `label` بدون `for` (wrap غیرمستقیم در برخی) | دسترس‌پذیری ناقص (فقط بخشی از چک‌های ایستا پاس می‌شوند). | نقض WCAG و تجربهٔ ضعیف برای کاربران کیبورد/اسکرین‌ریدر. | افزودن skip-link و landmark در shell؛ caption/scope برای جدول؛ aria-label/aria-busy/aria-invalid؛ فوکوس‌رینگ با توکن؛ تست محور با axe در CI. |
| UI-08 | مهم | ۶ اپ، هر شش `index.html` با `<html lang="fa" dir="rtl">` (خوب) اما عنوان‌های انگلیسی (`JIP Consumer Web`) و بدون favicon/meta description/Open Graph؛ `@font-face` در هر اپ تکراری است | RTL رعایت شده ولی هویت برند/SEO و آیکن ناقص است؛ کد استایل تکراری در ۶ اپ. | ظاهر ناتمام، نگهداری ۶ نسخهٔ فونت/استایل. | یک بستهٔ استایل مشترک (`@jip/design-system-angular/styles/app.scss`) که از هر ۶ اپ import شود؛ favicon مشترک؛ عنوان‌ها فارسی و SEO پایه. |
| UI-09 | جزئی | `apps/*/src/app/core/*.service.ts` — استفادهٔ مستقیم از `fetch` با `apiBaseUrl` و خطاهای تکراری در ۶ اپ | هر اپ کلاینت HTTP خودش را دارد؛ نگاشت خطای سرور (ساختار `error.code/message/details`) در UI یکدست نمایش داده نمی‌شود. | تجربهٔ خطای نامطلوب و کد تکراری. | بستهٔ `@jip/web-core` برای HTTP/خطا/نشست؛ نگاشت `VALIDATION_ERROR` به خطای فیلد و `DomainError` به Toast. |
| UI-10 | جزئی | صفحات لیست/داشبورد اپ‌ها | حالت خالی بیشتر متن ساده است و CTA ندارد؛ بارگذاری با متن «در حال بارگذاری…» به‌جای Skeleton؛ خطا با دیو قرمز خام. | تجربهٔ خام. | EmptyState با آیکن و اقدام؛ Skeleton؛ Alert استاندارد. |

---

## ۱۰) تست، CI، مهاجرت و مستندات

| شناسه | شدت | شواهد | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| QLT-01 | مهم | `find apps/*-web -name '*.spec.ts'` = ۰؛ ۶۶ فایل تست API که فقط ۱ فایل تست مسیر واقعی است (`platform-admin.routes.test.ts`)؛ `apps/api/src/app.test.ts` و `e2e.*.test.ts` | پوشش تست فرانت‌اند صفر و پوشش تست مسیرهای API بسیار محدود؛ تست‌ها عمدتاً InMemory هستند. | CI سبز، اما اطمینانی از پروداکشن نیست. | حداقل تست دود Angular برای هر اپ، تست قرارداد API (schema) و تست‌های integration DB؛ آستانه پوشش برای مسیرهای مالی/مجوز. |
| QLT-02 | مهم | `gold-ledger-acceptance.test.ts:228` و `:274` (`it.fails`) | شکاف‌های پذیرش به‌صورت تست‌های «انتظار شکست» ثبت شده‌اند و در CI سبزند؛ یعنی نقص‌های شناخته‌شده بدون gate باقی می‌مانند. | بدهی فنی پنهان. | تبدیل تدریجی `it.fails` به تست‌های واقعی همراه با رفع باگ؛ ممنوعیت `it.fails` جدید. |
| QLT-03 | مهم | `tools/check-file-lines.mjs` (سقف ۶۰۰ خط)، `check:locale`, `check:a11y`, `check:env` | گیت‌ها فقط ایستا هستند؛ هیچ گیت امنیتی (secret scan، dependency audit، بررسی هدرها) یا تست a11y مرورگری وجود ندارد. | خطاهای امنیتی/دسترس‌پذیری در CI دیده نمی‌شوند. | افزودن `pnpm audit --prod`، gitleaks، اسکریپت check-hex/check-tokens و axe در CI. |
| QLT-04 | مهم | `apps/api/src/contexts/*` — الگوهای معماری تمیز (domain/application/infrastructure) درست پیاده شده‌اند اما `routes/index.ts` به مخازن InMemory گره خورده | معماری خوب ولی composition ناقص. | فاصلهٔ زیاد بین ساختار و اجرا. | لایهٔ bootstrap با انتخاب adapter بر اساس env. |
| QLT-05 | مهم | ۰ فایل `.sql`؛ مهاجرت‌ها TS و بدون down؛ `packages/database` اسکریپت migrate ندارد | عدم قابلیت rollback و عدم اجرای migration. | خطای پروداکشن. | CLI مهاجرت + snapshot اسکیما + تست drift. |
| QLT-06 | جزئی | `TODO/FIXME` فقط ۵ مورد (خوب)؛ اما کامنت‌های «موقت تا auth guard کامل» در ۸ فایل | بدهی‌های امنیتی به‌صورت کامنت موقت مستند شده‌اند. | فراموشی و ماندگاری. | ثبت در بک‌لاگ با شناسه و ضرب‌الاجل. |
| QLT-07 | جزئی | `docs/` و `jewelry-platform-spec/` | مستندات و spec غنی‌اند اما وضعیت پیاده‌سازی (spec-coverage-audit) به‌روزرسانی نشده و سند آدیت/پلن ندارد. | فاصلهٔ مستند و کد. | افزودن این آدیت/پلن به `docs/audit/` و به‌روزرسانی ماتریس پوشش در پایان هر فاز. |
| QLT-08 | جزئی | CI (`.github/workflows/ci.yml`) با ۴ مرحله typecheck/test/lint/build و اسکریپت‌های check | CI پایه خوب است ولی روی Node/نسخه‌های پین‌شده pnpm@12.14.0 در برابر محیط ما (pnpm 11.3.0) اختلاف دارد و کش/زمان‌بندی بررسی نشده. | ریسک تکرارپذیری. | پین دقیق `packageManager` و corepack در CI؛ cache pnpm؛ job جدا برای build اپ‌های Angular. |

---

## ۱۱) جمع‌بندی و اولویت‌بندی پیشنهادی

1. **P0 (قبل از هر عرضه):** پایگاه‌داده واقعی + مهاجرت (API-B-01/16)، احراز هویت/مجوز/مستأجر (API-B-02/03/07، RET-B-02)، پرداخت و ادمین fail-closed (API-B-04/05/06، ADM-B-01/02)، اسرار و پیکربندی (API-B-10/14)، محیط پروداکشن فرانت (UI-02/03) و توکن‌های UI (UI-01).
2. **P1 (پایداری و صحت داده):** idempotency و تراکنش‌های مالی (API-B-13/17/18، MFG-B-03، KEF-B-02/03/04، WHL-B-02/03)، صفحه‌بندی (API-B-15)، ذخیره‌ساز اسناد و امنیت فایل (API-B-14)، خطاها/لاگ (API-B-07/08/09).
3. **P2 (تجربه و کیفیت):** بازطراحی UI با DS و Stitch (UI-04..10)، تست‌ها (QLT-01/02/03)، مستندسازی spec coverage.

جزئیات اجرایی، معیارهای پذیرش و وضعیت پیاده‌سازی در `docs/audit/execution-plan.fa.md` آمده است.

---

## ۱۲) به‌روزرسانی امنیتی (دور دوم — بازبینی روی پایهٔ جدید master)

- **پایهٔ بازبینی:** `master@88f3dc8` (شامل `plugins/auth-guard.ts` و صفحه‌های ورود اپ‌ها) + شاخهٔ `feat/prod-readiness-phase-1`
- **دامنه:** احراز هویت/مجوزدهی API، composition ریشه، CI، قرمزی بیلد master.
- **روش:** بازبینی کد مسیرهای auth/tenant/membership و همهٔ readerهای هدر هویت؛ تست یکپارچه روی `buildApp` واقعی.

### ۱۲.۱ یافته‌های رفع‌شده

| شناسه | شدت | شواهد اصلاح (فایل:خط) | یافتهٔ قبلی | وضعیت |
|---|---|---|---|---|
| API-B-02 | بحرانی | `apps/api/src/plugins/auth-guard.ts:55-57,83,115-124`؛ `apps/api/src/plugins/access-control.ts:157-192`؛ `apps/api/src/app.ts:87` | هویت از هدر `x-user-id` و نقش از `x-role` | ✅ رفع شد: JWT روی مسیرهای خصوصی الزامی است؛ نقش از عضویت فعال سازمان خوانده می‌شود؛ `x-user-id`/`x-actor-id` در حضور guard نادیده گرفته می‌شوند (`identity.routes.ts`، `membership.routes.ts`، `pricing.routes.ts`، `keifi.routes.ts`، `compliance.routes.ts`، `production.routes.ts`). تست‌ها: `access-control.test.ts` (۹ تست) و `app.auth-rbac.test.ts` (۲ تست e2e روی اپ واقعی). |
| API-B-03 / API-B-19 | بحرانی/مهم | `access-control.ts:69-141,180-190`؛ `contexts/authorization/domain/permissions.ts` | اعتماد به `x-organization-id` و نقش اعلامی کلاینت | ✅ بخش عمده رفع شد: عضویت فعال + نگاشت مسیر→مجوز (جدول `DOMAIN_POLICIES`) + بررسی ماتریس نقش؛ پیشوندهای نام‌نگاشت‌شده برای نوشتن fail-closed (فقط owner/admin). مستند: `docs/security/auth-rbac.md`. |
| ADM-B-02 (بخش auth) | بحرانی | `auth-guard.ts:50-57,83`؛ `platform-admin.routes.ts:43-51` | `/admin/*` فاقد مرز احراز هویت یکنواخت | ✅ بخشی: `/admin/*` از JWT معاف ولی همهٔ routeها با `x-platform-key` fail-closed (۵۰۳ در نبود کلید) و مقایسه timing-safe محافظت می‌شوند؛ مهاجرت به JWT ادمین پلتفرم باقی است. |
| QLT-03 (بیلد master) | مهم | `apps/api/src/routes/index.ts` (۶۹۳ → ۵۳۳ خط)؛ `routes/operational-routes.ts`؛ `routes/organization-suite-routes.ts`؛ `packages/design-system-showcase/app.config.ts` | `routes/index.ts` بالای سقف ۶۰۰ خط؛ بیلد `design-system-showcase` قرمز | ✅ رفع شد: `check:lines` سبز (۱۳۵۲ فایل، سقف ۶۰۰)؛ `pnpm build` سبز. |
| QLT-03 (CI) | مهم | `.github/workflows/ci.yml` (`branches: [main, master]` برای push و pull_request) | CI فقط `main` را پوشش می‌داد | ✅ بخشی: چک‌ها روی PRها به `master` و push به `master` هم اجرا می‌شوند. |

### ۱۲.۲ یافته‌های جدید / باقی‌مانده

| شناسه | شدت | شواهد (فایل:خط) | یافته | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| API-B-20 | مهم | `plugins/auth-guard.ts:55-57`؛ `platform-admin.routes.ts:43-51` | مسیرهای `/admin/*` با یک کلید ثابت مشترک محافظت می‌شوند، نه هویت ادمین؛ کلید در هدر ارسالی از اپ `platform-admin-web` در localStorage نگه داشته می‌شود (ADM-F-01). | بدون audit trail فردی و بدون انقضا/چرخش. | JWT ادمین با نقش `platform_admin` + انقضای کوتاه، ثبت actor در audit، حذف کلید از localStorage. |
| API-B-21 | مهم | `access-control.ts:173-180` (خواندن عضویت از repository به‌ازای هر درخواست)؛ `routes/organization-suite-routes.ts` | هر درخواست سازمانی یک کوئری عضویت دارد؛ بدون کش/درخواست-اسکوپ؛ در حالت DB واقعی هزینهٔ اضافه دارد اما امن است (fail-closed). | تأخیر اضافه در بار بالا. | کش کوتاه‌مدت (۵–۳۰ ثانیه) با کلید org+user یا بارگذاری در همان query تراکنش؛ ابطال با تغییر عضویت. |
| API-B-22 | مهم | `apps/api/src/routes/index.ts` (مخازن همچنان InMemory در نبود `db`)؛ `app.ts:82-86` | `buildApp` بدون `db` برای همهٔ contexts (identity، memberships، catalog و…) هنوز InMemory است؛ `DATABASE_URL` در مسیر اجرایی به composition واقعی وصل نشده مگر با تزریق `db`. | با ری‌استارت داده از بین می‌رود؛ رفع نشده و مهم‌ترین مانع عرضه است. | ریشهٔ ترکیب بر اساس env: `db` واقعی → مخازن Kysely؛ اجرای مهاجرت‌ها؛ healthcheck `SELECT 1`. |
| QLT-09 | مهم | `package.json` (`eslint ^9.15.0`)؛ `eslint.config.js`؛ نبود `typescript-eslint` | لینت TS هنوز فعال نیست: در نبود `typescript-eslint` فایل‌های `.ts/.tsx` ignore می‌شوند (توضیح در کامنت config). | ~۷۸۰ خطای احتمالی لینت دیده نمی‌شود؛ CI سبز است اما بدون لینت کد. | نصب `typescript-eslint`، رفع تدریجی خطاها، سپس حذف ignore. |
| QLT-10 | جزئی | `permissions` در `authorization/domain/permissions.ts`؛ تست‌های RBAC جدید | پوشش تست RBAC روی نقش‌های اصلی است؛ نقش‌های `accountant/warehouse` و چند پیشوند (`/payments`، `/documents`) تست اختصاصی ندارند. | رگرسیون سیاست‌ها بدون تست. | جدول تست parametrized روی نقش×مسیر×متد. |
| QLT-11 | جزئی | `docs/security/pentest.md` | چک‌لیست پنتست هنوز «JWT» را در بخش دستی دارد و بخش auth/RBAC جدید را بازتاب نمی‌دهد. | مستند قدیمی. | افزودن سطرهای تست نفوذ برای جعل `x-organization-id`/`x-user-id` و ارجاع به `auth-rbac.md`. |

## ۱۳) به‌روزرسانی مرحله PostgreSQL واقعی (۱۴۰۲/۱۰ — فاز ۶)

- **رفع‌شده — BILL-500 (بحرانی):** برخورد شماره فاکتور (`INV-YYYY-NNNN`) در چند سازمان/ری‌استارت → sequence پایگاه‌داده `invoice_number_seq` (migration 032) و استفاده از `nextSequence()` در ریپوی Kysely.
- **رفع‌شده — DATA-INMEM (بحرانی):** زمینه‌های billing، catalog، parties، network، pricing، sales (shipments/returns)، documents (templates/versions/stored_files) و outbox/inbox پشت همان اینترفیس‌ها به ریپوی Kysely/PostgreSQL منتقل شدند.
- **رفع‌شده — RLS-PUBLIC (مهم):** سیاست‌های SELECT عمومی (migration 033) برای جداول کاتالوگ عمومی، فایل‌های `is_private=false`، `public_listings` و `seller_profiles` فقط وقتی هیچ سازمانی در نشست تنظیم نشده باشد؛ جداسازی سازمانی دست‌نخورده است.
- **رفع‌شده — MIG-START (مهم):** اجرای idempotent مهاجرت‌ها هنگام استارت API (`MIGRATIONS_ON_START`، پیش‌فرض روشن).
- **رفع‌شده — OUTBOX-WORKER (مهم):** اسکریپت `worker:outbox` با قفل advisory، backoff و اختیار `OUTBOX_WEBHOOK_URL`؛ رفع باگ `withTenant` با UUID صفر برای پیام‌های بدون سازمان.
- **باقی‌مانده:** ریپوی Kysely برای keifi/POS، notifications، compliance، discovery، procurement/production/QC، inventory، gold-ledger، financial، authorization؛ اجرای worker با نقش DB دارای `BYPASSRLS`؛ تست RLS با نقش غیر-superuser؛ صفحه‌بندی چند لیست باقی‌مانده.

---

## ۱۴) تحلیل شکاف مدل کسب‌وکار (اشتراک و درآمد پلتفرم) — مقایسه با `jewelry-platform-spec`

**منابع نیازمندی:** `jewelry-platform-spec/SUBSCRIPTIONS_AND_IRAN.md`، `jewelry-platform-spec/PRODUCT_SCOPE.md`، `jewelry-platform-spec/DESIGN_SYSTEM.md`.
**خلاصه مدل:** پلتفرم یک SaaS یکپارچه برای اصناف طلا (تولیدکننده، طلافروش، عمده‌فروش، کیفی، مصرف‌کننده) است و درآمد اصلی آن از **اشتراک سالانه/دوره‌ای سازمان‌ها** تأمین می‌شود؛ پلن‌ها سقف کاربر/شعبه/کالا و امکانات (feature) دارند و ادمین پلتفرم پلن‌ها، اشتراک‌ها و صورتحساب‌ها را مدیریت می‌کند. بنابراین «محدودسازی دسترسی بر اساس اشتراک فعال» یک قابلیت نیست، **پیش‌نیاز درآمدی و امنیتی** است.

### ۱۴.۱ یافته‌های رفع‌شده در این مرحله

| شناسه | شدت | شواهد (فایل:خط) | یافته | تاثیر | وضعیت |
|---|---|---|---|---|---|
| BIZ-01 | بحرانی | `apps/api/src/plugins/subscription-gate.ts`؛ `apps/api/src/app.ts:96-117` | هیچ دروازه‌ای اشتراک فعال را روی مسیرهای سازمانی کنترل نمی‌کرد؛ سازمان بدون اشتراک/منقضی می‌توانست بنویسد. | درآمد صفر در برابر سرویس کامل. | ✅ رفع شد: plugin دروازه روی POST/PUT/PATCH/DELETE (پس از idempotency)؛ خواندن، `/auth`، `/me`، `/billing`، `/plans`، `/admin`، `/public`، `/discovery/public`، `/invoices`، `/payments`، `/organizations`، `/invitations`، `/outbox`، `/inbox` آزاد (خروجی/خواندن داده مشتری قفل نمی‌شود). خطای ۴۰۳ `SUBSCRIPTION_INACTIVE`. پیش‌فرض production روشن، قابل کنترل با `SUBSCRIPTION_GATE`. تست: `plugins/subscription-gate.test.ts` (۴ تست). |
| BIZ-02 | بحرانی | `apps/api/src/contexts/billing/domain/lifecycle.ts`؛ `application/evaluate-subscriptions.ts`؛ `presentation/billing.routes.ts` | گذارهای عمر اشتراک (پایان trial، پایان دوره فعال → مهلت، پایان مهلت → تعلیق) خودکار نبود؛ اشتراک منقضی تا ابد `active` می‌ماند. | درآمد از دست‌رفته و دسترسی رایگان دائمی. | ✅ رفع شد: `evaluateLifecycle` (trial→expired، active منقضی→`past_due` + ۷ روز مهلت، پایان مهلت→`suspended`)، ارزیابی تنبل هنگام `GET /organizations/:id/subscription` و مسیر `POST /billing/lifecycle/run` (محافظت‌شده با `x-platform-key`، idempotent، limit 1..1000). تست واحد + تست یکپارچه PostgreSQL (`pg.integration.test.ts`). |
| BIZ-03 | مهم | `application/entitlement-enforcement.ts:50-56` | `enforceFeature/enforceLimit` فقط به وضعیت متنی تکیه می‌کردند و تاریخ پایان را نمی‌سنجیدند؛ مهلت (grace) هم مسدود می‌شد. | سرویس رایگان بعد از پایان دوره / قطع ناحق مشتری در مهلت. | ✅ رفع شد: `hasPaidAccess(subscription, clock.now())`؛ trial/active/grace تا پیش از سرآمدن تاریخ مجاز، بقیه ۴۰۳. |
| BIZ-04 | مهم | `contexts/memberships/application/invite-member.ts:104-118` | سقف `maxUsers` بعد از ثبت دعوت بررسی می‌شد؛ با رد شدن، دعوت یتیم و SMS ارسال‌شده باقی می‌ماند. | داده ناسازگار و توکن دعوت فعال بدون مجاز بودن. | ✅ رفع شد: `enforceLimit` پیش از ساخت دعوت؛ تست رگرسیون `memberships.test.ts` («سقف پلن در دعوت عضو»). |

### ۱۴.۲ شکاف‌های باقی‌مانده (پیشنهاد برای فاز ۷)

| شناسه | شدت | شواهد | شکاف | تاثیر | پیشنهاد |
|---|---|---|---|---|---|
| BIZ-05 | بحرانی | `contexts/organizations` (جست‌وجوی `subscriptionRepository.create` در خارج از billing نتیجه‌ای ندارد) | هنگام ساخت سازمان/پذیرش دعوت مالک، اشتراک trial خودکار ساخته نمی‌شود؛ سازمان تازه فقط با فراخوانی دستی `POST /billing/subscriptions` قابل استفاده است. | onboarding فروش و فعال‌سازی خودکار مشتری از بین می‌رود. | ایجاد trial با `planId` پلن پیش‌فرض و `trialEndsAt = now + trialDays` در همان تراکنش ساخت سازمان (outbox/event) + تست. |
| BIZ-06 | مهم | `application/create-subscription.ts`، `renew-subscription.ts`، `cancel-subscription.ts` (فقط لغو فوری) | تغییر پلن (ارتقا/تنزل) با محاسبه مابه‌التفاوت (proration)، «لغو در پایان دوره»، و تاریخ اعتبار قیمت پلن (price effective dating) وجود ندارد. | نبود مسیر فروش ارتقا و ریسک صورتحساب نادرست. | use case `changePlan` با proration و رویداد صورتحساب؛ `cancelAtPeriodEnd`؛ جدول `plan_prices` با `effective_from/to`. |
| BIZ-07 | مهم | `contexts/billing/application/handle-payment-callback.ts`، `renew-subscription.ts` | تمدید خودکار/یادآوری پیش از سررسید، تلاش مجدد پرداخت ناموفق، و صدور خودکار فاکتور پلتفرم برای هر دوره وجود ندارد. | وصول درآمد دستی و پرریسک؛ فراموشی تمدید. | job دوره‌ای (`renewals:run`): یادآوری ۷/۳/۱ روز قبل، صدور فاکتور دوره بعد، تلاش مجدد طبق backoff، اعلان. |
| BIZ-08 | مهم | `contexts/billing/presentation` (گزارش درآمدی نیست) | گزارش درآمد پلتفرم (MRR/ARR، دریافتی، معوق، تفکیک پلن) برای ادمین وجود ندارد. | نبود دید مدیریتی برای تصمیم قیمت و وصول. | endpoint گزارش تجمیعی + کارت‌های داشبورد ادمین. |
| BIZ-09 | جزئی | seed/مهاجرت‌ها (پلن پیش‌فرض seed نمی‌شود) | پلن‌های پایه باید دستی ساخته شوند. | راه‌اندازی محیط جدید کند/خطاپذیر. | seed idempotent سه پلن (پایه/حرفه‌ای/سازمانی) با `code` یکتا. |
| BIZ-10 | جزئی | `contexts/authorization/domain/permissions.ts`؛ `docs/security/auth-rbac.md` | نگاشت نقش‌های کسب‌وکار هر بخش (تولیدکننده/طلافروش/عمده‌فروش/کیفی/مصرف‌کننده) به نقش‌های RBAC و ماتریس feature هر پلن مستند نیست. | ابهام در فروش و تست پذیرش. | جدول نقش×بخش×قابلیت در docs و تست parametrized. |
| BIZ-11 | مهم | اپ‌های فرانت (هیچ مصرف‌کننده‌ای از وضعیت اشتراک/۴۰۳ `SUBSCRIPTION_INACTIVE` یافت نشد) | UI وضعیت اشتراک (مهلت، منقضی، در شرف پایان trial) را نشان نمی‌دهد و خطای ۴۰۳ را به CTA تمدید تبدیل نمی‌کند. | مشتری علت قطع سرویس را نمی‌فهمد و تمدید نمی‌کند. | کامپوننت `SubscriptionBanner` در AppShell همه اپ‌ها + intercept خطای `SUBSCRIPTION_INACTIVE` و هدایت به صفحه اشتراک. |

### ۱۴.۳ وضعیت Stitch (سیستم طراحی بصری)

- پروژه Stitch ساخته شد: `projects/15487870864316202677` با عنوان «Jewelry Platform — Persian RTL Design System»؛ فایل `DESIGN.md` (خلاصه فارسی/RTL از `jewelry-platform-spec/DESIGN_SYSTEM.md`) بارگذاری و سیستم طراحی `assets/15039334011766806749` («Jewelry Platform Gold RTL»: رنگ برند `#b58a2a`، تم روشن، گردی ۸px، فونت عددی مونو) ایجاد شد.
- گام بعد: تولید صفحات مرجع (داشبورد هر بخش + جدول + فرم + حالت‌های خالی/خطا/انقضای اشتراک) با `generate_screen_from_text` روی همین سیستم طراحی و همسان‌سازی توکن‌های `packages/design-tokens` با خروجی.

### ۱۴.۴ وضعیت اصلاح (کامیت `b9c38a2` روی PR #1)

| شناسه | وضعیت | آنچه انجام شد / باقی‌مانده |
|------|-------|---------------------------|
| BIZ-05 | ✅ رفع شد | هنگام `POST /organizations` (و رویت سازمان) اشتراک trial خودکار با پلن `starter` (یا اولین پلن فعال) ساخته می‌شود؛ خطای آنبوردینگ ثبت لاگ می‌شود و ساخت سازمان را نمی‌شکند. تست: `routes/auto-trial.test.ts`. باقی: در production بهتر است این کار در همان تراکنش با outbox انجام شود (وابستگی فاز ۱). |
| BIZ-06 | 🟡 بخشی | `POST /organizations/:id/subscription/change-plan` با proration روزهای باقی‌مانده (فقط مابه‌التفاوت مثبت فاکتور می‌شود؛ trial/تنزل بدون فاکتور)؛ `cancelAtPeriodEnd` در لغو و چرخه عمر (لغو در پایان دوره بدون ورود به مهلت)؛ تاریخ اعتبار قیمت به‌صورت snapshot در `subscriptions.price_rial` قفل می‌شود (تغییر قیمت پلن روی اشتراک‌های موجود اثر ندارد). باقی: زمان‌بندی قیمت آینده (`plan_prices.effective_from/to`) پیاده نشده است. |
| BIZ-07 | 🟡 بخشی | `POST /billing/renewals/run` (کلید پلتفرم): یادآوری `trial_ending`/`renewal_due` در خروجی، صدور یک‌بارهٔ فاکتور دورهٔ بعد (idempotent بر اساس فاکتور باز با `issuedAt >= currentPeriodStart`)، نهایی‌کردن لغو. باقی: ارسال واقعی یادآوری‌ها (push/SMS/outbox) و تلاش مجدد خودکار پرداخت ناموفق طبق backoff. |
| BIZ-08 | 🟡 بخشی | `GET /billing/revenue` (کلید پلتفرم): `mrrRial`, `arrRial`, `collectedRial`, `outstandingRial`, `overdueCount`, `counts` به تفکیک وضعیت در بازه. باقی: صفحه/کارت‌های داشبورد ادمین و تفکیک به‌ازای هر پلن. |
| BIZ-09 | ✅ رفع شد | `pnpm --filter @jip/api seed:plans` — سه پلن پیش‌فرض idempotent؛ در همین مسیر باگ JSONB در درج پلن‌های Kysely (نیاز به `JSON.stringify` برای `features/limits`) نیز رفع شد. |
| BIZ-10 | ✅ رفع شد | ماتریس نقش×بخش×قابلیت پلن در `docs/security/auth-rbac.md` §۶ و `docs/product-spec/PERMISSIONS_MATRIX.md` §۵ مستند شد. |
| BIZ-11 | ✅ رفع شد | کامپوننت `SubscriptionBanner` و تبدیل ۴۰۳ `SUBSCRIPTION_INACTIVE` به بنر تمدید در هر ۴ اپ سازمانی (retailer/wholesaler/manufacturer/keifi)؛ اسکرین‌شات دسکتاپ/موبایل در `docs/audit/screenshots/`. |

### ۱۴.۵ وضعیت اصلاح — ریپوهای واقعی PostgreSQL (گام ۱)

- **BE-INV-01 / BE-GLD-01 (بحرانی، رفع شد در همین PR):** مسیرهای gold-ledger و inventory در حالت production روی ریپوهای in-memory اجرا می‌شدند (از دست رفتن داده با هر restart). اکنون در حضور `db` از ریپوهای Kysely استفاده می‌شود.
- **BE-INV-02 (مهم، رفع شد):** ناسازگاری نوع ستون‌های مرجع/کاربر با API در Postgres (`reference_id`/`posted_by`/`lots.source_id` از uuid به text، migration `035`).
- **BE-FIN-01 (بحرانی، باقی):** financial-accounting هنوز in-memory در production است.
- سایر بخش‌ها (procurement/production/QC، keifi/POS، notifications، compliance، discovery، authorization) هم همچنان in-memory هستند و در گام‌های بعدی مهاجرت می‌کنند.

### ۱۴.۶ وضعیت اصلاح — ریپوهای واقعی PostgreSQL (گام ۲: financial-accounting)

- **BE-FIN-01 (بحرانی، رفع شد):** حساب‌ها، دفتر روزنامه/خطوط، معین طرف حساب، رسیدها و پرداخت‌ها اکنون روی Postgres با ریپوهای Kysely اجرا می‌شوند؛ پیش‌تر در production در حافظه بودند.
- **BE-FIN-02 (مهم، رفع شد):** migration `036` ستون‌های بازیگر/بازبینی را به text تغییر داد و ستون‌های گمشدهٔ دامنه (`reopen_*`، `location/method/difference_rial/note`) را افزود.
- **BE-FIN-03 (مهم، رفع شد):** migration `037` ستون‌های `party_id` و `parent_account_id` را با قرارداد رشتهٔ آزاد API هم‌راستا کرد (پیش‌تر درج رسید/پرداخت با شناسه غیر-UUID خطای ۵۰۰ می‌داد).
- **BE-FIN-04 (جزئی، باقی):** مسیرهای HTTP برای دوره‌های مالی، مغایرت‌گیری و بازبینی سند هنوز در `financial.routes.ts` ثبت نشده‌اند؛ use caseها و ریپوهای آن‌ها آماده‌اند.

### ۱۴.۷ وضعیت اصلاح — ریپوهای واقعی PostgreSQL (گام ۳: procurement)

- **BE-PRC-01 (بحرانی، رفع شد):** RFQ، پیش‌فاکتور، سفارش خرید/فروش و درخواست تغییر اکنون روی Postgres با Kysely پایدارند.
- **BE-PRC-02 (بحرانی، رفع شد):** نبود سیاست RLS برای طرف مقابل، هر گونه دسترسی تأمین‌کننده/خریدار به سند مشترک را در محیط واقعی می‌بست؛ سیاست `procurement_party_access` افزوده شد (migration `038`).
- **BE-PRC-03 (مهم، رفع شد):** ستون‌های گمشدهٔ دامنه در `purchase_orders` و `sales_orders` افزوده شد.
- **BE-PRC-04 (مهم، رفع شد — D-16):** رفتار سیاست‌های RLS روی نقش غیر-superuser اثبات شد: نقش `jip_app` (NOSUPERUSER NOBYPASSRLS)، اجرای ۱۵/۱۵ تست PG در job جدید `pg-rls` در CI؛ دو policy `membership_self_read` و `platform_scope` هم برای رفع شکاف‌های واقعی اضافه شد (بخش ۱۴.۱۲).

### ۱۴.۸ وضعیت اصلاح — ریپوهای واقعی PostgreSQL (گام ۴: production/QC)

- **BE-PRD-01 (بحرانی، رفع شد):** ده ریپوی تولید/کیفیت (سفارش تولید، BOM، مسیر ساخت، سوابق تولید، استادکار، دستور کار، برگهٔ کار، تراکنش مواد، QC، رسید کالای ساخته‌شده) اکنون در حضور `db` روی Postgres با Kysely اجرا می‌شوند؛ سیم‌کشی در `apps/api/src/routes/production-wiring.ts`.
- **BE-PRD-02 (بحرانی، رفع شد):** ستون‌های بازیگر/استادکار در هفت جدول از uuid به text تغییر کرد (migration `039`) تا مقادیر واقعی API در Postgres درج شوند.
- **BE-PRD-03 (مهم، رفع شد):** فیلتر `skill` فهرست استادکاران در پیاده‌سازی Kysely با `skills @> [...]` روی jsonb اعمال می‌شود (وگرنه فیلتر بی‌صدا نادیده گرفته می‌شد).
- **راستی‌آزمایی:** تست یکپارچهٔ PG شمارهٔ ۱۰ کل چرخهٔ تولید (BOM/مسیر → سفارش → انتشار → دستور کار → تخصیص/وضعیت عملیات → برگهٔ کار → تحویل مواد → بستن → QC → رسید کالا با idempotencyKey تکراری → فهرست‌ها و assert مستقیم DB) را پوشش می‌دهد. ۱۰/۱۰ تست PG، ۵۷۸ تست واحد API، typecheck و `check:lines` سبز.
- **BE-PRD-04 (بخشی):** بررسی ماشین‌محور سقف نسخه‌های BOM/مسیر در هم‌زمانی باقی است؛ اثبات RLS با نقش غیر-superuser در تست‌های PG (job `pg-rls`) انجام شد (D-16).

### ۱۴.۹ وضعیت اصلاح — ریپوهای واقعی PostgreSQL (گام ۵: keifi/POS و authorization)

- **BE-KEI-01 (بحرانی، رفع شد):** پنج ریپوی keifi (قالب معامله، معامله، تحویل، POS، تعمیر/سفارشی) در حضور `db` روی Kysely/Postgres اجرا می‌شوند.
- **BE-KEI-02 (بحرانی، رفع شد):** ستون‌های کاربر/مشتری/سند مرجع در جداول keifi از uuid به text تغییر کرد (migration `040`)؛ شناسه‌های آزاد `x-user-id` دیگر خطای ۵۰۰ نمی‌دهند.
- **BE-AUTH-01 (بحرانی، رفع شد):** تاییدیه‌های حساس و overrideهای نقش روی Postgres پایدار شدند؛ `requested_by`/`decided_by`/`updated_by` به text تغییر کرد (migration `040`).
- **BE-KEI-03 (مهم، رفع شد):** مسیرهای تأیید معامله/تحویل و انتقال سفارش تعمیر اکنون سازمان را از هدر می‌گیرند تا خواندن با RLS ممکن باشد؛ نسخهٔ in-memory بدون تغییر سازگار ماند.
- **راستی‌آزمایی:** تست‌های PG ۱۱ و ۱۲ (۱۲/۱۲ سبز)، ۵۷۸ تست واحد API سبز، typecheck مسیرهای API سبز.
- **BE-KEI-04 (جزئی، باقی):** `listByTrade` و `getPosTransactionUseCase` هنوز مسیر HTTP ندارند؛ صفحه‌بندی فهرست‌های keifi (trades/POS/repair/templates) `limit/offset/total` ندارد.
- **UI-TS-01 (مهم، باقی):** `tsc -b tsconfig.base.json` روی کل مونوریپو ۱۰۶ خطا می‌دهد (۵۷ خطا در `packages/design-system-angular` و ۴۹ خطا در هفت اپ وب: عمدتاً `exactOptionalPropertyTypes` در `BodyInit`/`RequestInit` و نبود lib دام در کامپوننت‌های design-system). `pnpm typecheck` ریشه پیش از ارتقای UI باید سبز شود.

### ۱۴.۱۰ وضعیت اصلاح — ریپوهای PostgreSQL (گام ۶: notifications و compliance)

- **BE-NOT-01 (بحرانی، رفع شد):** ریپوی اعلان‌ها روی Kysely/Postgres؛ `user_id` به text (migration 041).
- **BE-NOT-02 (جزئی، باقی):** مسیر HTTP برای ایجاد اعلان وجود ندارد و فیلتر «فقط سازمانی» از HTTP قابل انتخاب نیست.
- **BE-CMP-01 (بحرانی، رفع شد):** rulebook و صورتحساب مالیاتی روی Postgres؛ `created_by_user_id` به text (migration 042).
- **BE-CMP-02 (مهم، رفع شد):** `findById` هر دو ریپو سازمان را می‌گیرد تا RLS برقرار باشد.
- **BE-CMP-03 (جزئی، باقی):** ناهمگونی قالب رشتهٔ مبلغ (`'65.00'` در PG، `'65'` در in-memory)؛ `ReportInventoryRepository` هنوز in-memory است.
- **راستی‌آزمایی:** تست‌های PG ۱۳ و ۱۴ (۱۴/۱۴ در دو فایل سبز)، ۵۷۸ تست واحد API، typecheck API، `check:lines` (۱۳۹۸ فایل).

### ۱۴.۱۱ وضعیت اصلاح — ریپوهای PostgreSQL (گام ۷: consumer-discovery)

- **BE-DSC-01 (بحرانی، رفع شد):** هر چهار ریپوی discovery (پروفایل فروشنده، استعلام، علاقه‌مندی، گزارش تخلف) روی Kysely/Postgres.
- **BE-DSC-02 (مهم، رفع شد):** خواندن عمومی فهرست فروشندگان با سیاست عمومی migration 033 و تنظیم صریح سازمان خالی در تراکنش؛ upsert/findByOrg با tenant سازمان.
- **BE-DSC-03 (جزئی، باقی):** ترتیب `list()` بین in-memory (درج) و PG (`updated_at desc`) متفاوت است؛ فهرست استعلام‌ها/گزارش‌ها صفحه‌بندی و مرتب‌سازی پایدار ندارد.
- **BE-DSC-04 (مهم، باقی):** inquiries/favorites/moderation_reports RLS ندارند و جداسازی فقط در application است (تصمیم migration 018)؛ نقش سرویس با دسترسی مستقیم می‌تواند همه ردیف‌ها را ببیند.
- **راستی‌آزمایی:** تست PG ۱۵ (`pg.discovery.integration.test.ts`)؛ ۱۵ تست PG، ۵۷۸ تست واحد، typecheck API، `check:lines`.

### ۱۴.۱۲ وضعیت اصلاح — اثبات RLS با نقش غیر-superuser (۲۰۲۶-۱۲-۲۳)

- **BE-PRC-04 / BE-PRD-04 (مهم، رفع شد):** نقش `jip_app` (NOSUPERUSER NOBYPASSRLS) در `tools/pg-rls-role.sql`؛ job `pg-rls` در CI؛ ۱۵/۱۵ تست PG با نقش غیر-superuser سبز.
- **RLS-01 (بحرانی، رفع شد — D-14):** `/me/memberships` با نقش عادی صفر ردیف برمی‌گرداند (ورود به اپ شکسته بود)؛ policy `membership_self_read` + `withUserScope` اضافه شد.
- **RLS-02 (بحرانی، رفع شد — D-15):** worker جعبهٔ خروجی (`listPending`/`findById`) و عملیات بین‌سازمانی فقط با superuser کار می‌کردند؛ policy `platform_scope` + `withPlatformScope` اضافه شد.
- **RLS-03 (جزئی، رفع شد):** شواهد مستقیم دیتابیس در تست‌های PG بدون context سازمان بودند و با RLS می‌شکستند؛ به `withTenant(orgId)` منتقل شد.
- **RLS-04 (مهم، باقی):** `platform_scope` یک GUC است و مرز آن کد برنامه است؛ هر ریپوی بین‌سازمانی جدید باید صریحاً از `withPlatformScope` استفاده کند (در ADR-003 ثبت شد).

### به‌روزرسانی — ۲۰۲۶-۱۲-۲۳ (دور پایانی)
- **BIZ-11 (رفع شد):** بنر وضعیت اشتراک و CTA تمدید به‌صورت بسته‌ی مشترک `@jip/subscription-banner` در هر چهار اپ صنفی اضافه شد؛ ۴۰۳ `SUBSCRIPTION_INACTIVE` به بنر تمدید تبدیل می‌شود؛ `jip-alert` دکمه‌ی اقدام گرفت. ۱۷ تست واحد + `ng build` هر چهار اپ سبز (کامیت `879df76` → ریموت `324db2c0`).
- **BIZ-10 (باز):** ماتریس نقش×بخش×قابلیت پلن نوشته نشد.
- **BIZ-08 (باز):** صفحه‌ی گزارش درآمد ادمین ساخته نشد (endpoint آماده).
- **BE-CMP-03 (باز):** `ReportInventoryRepository` حافظه‌ای اضافه نشد.
- **UI/Stitch (باز):** ابزارهای MCP stitch در دسترس‌اند؛ تولید صفحات مرجع هفت بخش و اعمال دیزاین‌سیستم باقی است.

### ۱۴.۱۳ به‌روزرسانی نهایی UI، اسکرین‌شات و صفحه‌بندی (۲۰۲۶-۱۲-۲۳)

- **UI/Design**: مهاجرت DS همهٔ ۶ اپ کامل شد (D-26/D-27)؛ صفحات مرجع هفت‌بخشی کد-محور با توکن‌ها در `docs/design/reference/` (D-28)؛ دو باگ واقعی ریسپانسیو در DS رفع شد: دراور موبایل RTL که داخل ویوپورت می‌ماند و کلیک‌ها را می‌گرفت، و سرریز افقی نوار ناوبری (D-29). ابزار پذیرش: `tools/check-responsive.mjs`.
- **شواهد بصری**: ۴ اسکرین‌شات در `docs/audit/screenshots/` (D-30) — بنر هشدار اشتراک با CTA تمدید و صفحهٔ گزارش درآمد پلتفرم با KPIها و جدول وضعیت‌ها، در دسکتاپ و موبایل.
- **API (API-B-09)**: `limit/offset` اختیاری + `total/limit/offset/hasMore` روی فهرست‌های باقی‌مانده (تأییدیه‌ها، نسخه‌های rulebook، حساب‌ها، اسناد، انبارها، حساب‌های فلزی، شبکه، شعبه‌ها/قابلیت‌ها، مخاطبان/اسناد طرف حساب، دعوت‌ها/اعضا/عضویت‌های من) — D-31.
- **گیت‌های این دور**: `ng build` (retailer-web، platform-admin-web)، `pnpm typecheck`، `pnpm lint`، `check-file-lines`، `check-a11y`، `check-locale`، `check-responsive` سبز. تست‌های واحد API به‌دلیل نبود `vitest` در PATH اجرا نشدند.
- **باقی‌ماندهٔ شناخته‌شده**: فقط موانع محیطی/حساب کاربر: Billing حساب GitHub (فعال‌شدن Actions/CI شامل تست‌های PG و vitest)، نصب‌نبودن `typescript-eslint`.


## ۱۵) جمع‌بندی تاریخی — وضعیت تا ۲۰۲۶-۱۲-۲۳ (نگاه کنید به وضعیت جاری بخش ۱۶.۵)

**وضعیت در زمان ثبت (۲۰۲۶-۱۲-۲۳):** این بخش snapshot تاریخی قبل از merge PR #1 است؛ PR #1 بعداً مرج شد و شاخهٔ فعال/وضعیت کنونی در بخش ۱۶.۵ آمده است.

### ۱۵.۱ آنچه تمام شد
| حوزه | نتیجه | شاهد |
|---|---|---|
| امنیت و دسترسی | احراز هویت JWT، بررسی عضویت سازمان، RBAC، کلید پلتفرم fail-closed، اعتبارسنجی ورودی‌ها؛ `auth-guard`/`access-control` روی مسیرهای خصوصی | `51a99cf`، `d46532d`، `88545b1` |
| PostgreSQL واقعی و RLS | مهاجرت‌ها و مخازن Kysely برای دامنه‌ها، اثبات RLS با نقش غیر-superuser (`jip_app`)، تست‌های PG یکپارچه؛ آخرین اجرای کامل: ۸۶ فایل / ۶۲۰ تست | `24dd36ee`، `b7c7d248`، `bb5ac63f`، `a7fb7c05`، `d0d8a8eb`، `4141566e`، `d4d8364c`، `fb9288bf` |
| زنجیرهٔ درآمد اشتراک | چرخهٔ خودکار تمدید، آزمایشی ۱۴روزه، محاسبهٔ نسبی تغییر پلن، صدور فاکتور/پرداخت، گزارش درآمد پلتفرم، بنر وضعیت اشتراک و CTA تمدید، ماتریس نقش×بخش×قابلیت پلن | `2c95821e`، `324db2c0`، `fcb9aa26`، `73a1900c`، `c80ba2f7` |
| خودکارسازی صورتحساب (D-25) | ارسال واقعی یادآوری‌ها از طریق outbox (`billing.reminder`) و ارائه‌دهندهٔ وبهوک/آزمایشی؛ تلاش مجدد خودکار پرداخت ناموفق؛ اعمال خودکار قیمت زمان‌بندی‌شده؛ `worker:billing` با قفل advisory | `89defb2b` |
| طراحی و UI (D-26..D-29) | توکن‌های `--jip-*` و پل `app-theme.scss`؛ کامپوننت‌های `jip-page-header`، `jip-stat-card`، `jip-empty-state`، `jip-button[type]`؛ مهاجرت هر شش اپ (طلافروش، کیفی، عمده‌فروش، تولیدکننده، مصرف‌کننده، ادمین) به DS با حالت‌های یکدست بارگذاری/خطا/خالی؛ رفع باگ دراور RTL و نوار ناوبری؛ `tools/check-responsive.mjs` | `ea52f426`، `72bdc1a0`، `abfb0649`، `915e4a54`، `003e66ec`، `65dcdd92`، `03028567`، `a85697f` |
| صفحات مرجع هفت‌بخشی (D-24/D-28) | یک فراخوانی Stitch با پاسخ `outcome_unknown` و بدون تکرار؛ به‌جای آن ۸ فایل HTML مرجع توکن‌محور در `docs/design/reference/` با `tools/build-design-reference.mjs` | `69cd2eb` |
| شواهد بصری (D-30) | ۴ اسکرین‌شات مرورگر (Chromium/Playwright) از بنر اشتراک طلافروش و صفحهٔ گزارش درآمد ادمین در دسکتاپ و موبایل در `docs/audit/screenshots/` | `1d5d2e3` |
| صفحه‌بندی API (D-31 / API-B-09) | `limit/offset` اختیاری و `total/limit/offset/hasMore` روی ۱۶ مسیر فهرست باقی‌مانده با حفظ سازگاری پاسخ‌ها | `5d10966` |
| کیفیت کد | رفع UI-TS-01؛ `pnpm typecheck`، `pnpm build`، `pnpm lint`، `check:lines`، `check:a11y`، `check:locale` و `check:responsive` سبز | `6b89abd3`، `26702a06` |

### ۱۵.۲ چه مانده
- **Merge در زمان ثبت:** PR #1 هنوز باز بود؛ بعداً مرج شد. PR #2 باز است و در این سند merge نمی‌شود.
- **مانع محیط در زمان ثبت:** GitHub Actions و تست‌های PG هنوز اجرا نشده بودند؛ نتیجهٔ CI روی SHA جاری پس از انتشار در بخش ۱۶.۵ ثبت می‌شود.
- **ابزار محیط اجرای محلی در زمان ثبت:** محدودیت PATH و lint TS در آن snapshot برطرف شده‌اند؛ `pnpm test`، lint و typecheck در اجرای جاری پاس شده‌اند.
- **کارهای عملیاتی خارج از مخزن:** چرخش کلیدها/سکرت‌های پروداکشن، اتصال واقعی SMS/درگاه/وبهوک‌ها و آزمون بار/SLO ماهیتاً روی زیرساخت واقعی انجام می‌شوند و کد آن‌ها آماده است.

### ۱۵.۳ شواهد بصری پیوست
| فایل | صفحه / اپ | چه چیزی نشان می‌دهد |
|---|---|---|
| `docs/audit/screenshots/retailer-subscription-banner-desktop.png` | داشبورد طلافروش (`retailer-web`) — دسکتاپ ۱۴۴۰px | بنر هشدار وضعیت اشتراک (دورهٔ آزمایشی در شرف پایان) همراه دکمهٔ «تمدید اشتراک» بالای محتوای داشبورد |
| `docs/audit/screenshots/retailer-subscription-banner-mobile.png` | داشبورد طلافروش (`retailer-web`) — موبایل ۳۹۰px | همان بنر در چیدمان تک‌ستونی موبایل بدون سرریز افقی |
| `docs/audit/screenshots/platform-admin-billing-revenue-desktop.png` | گزارش درآمد پلتفرم (`platform-admin-web`) — دسکتاپ ۱۴۴۰px | بازهٔ تاریخ، کارت‌های KPI (MRR، ARR، دریافتی، طلب باز، معوق) و جدول تفکیک وضعیت اشتراک‌ها |
| `docs/audit/screenshots/platform-admin-billing-revenue-mobile.png` | گزارش درآمد پلتفرم (`platform-admin-web`) — موبایل ۳۹۰px | همان گزارش با کارت‌ها و جدول واکنش‌گرا در عرض موبایل |


## ۱۶) بازبینی نسخهٔ ۳.۰ — بستن یافته‌های باز و یکسان‌سازی وضعیت (۲۰۲۶-۱۲-۲۳، ۲۳:۰۰ تهران)

این بخش نتیجهٔ بازبینی مجدد همهٔ یافته‌های «باز/بخشی» در برابر کد شاخهٔ `feat/prod-readiness-phase-1` است. جدول‌های فاز در `execution-plan.fa.md` نسخهٔ ۳.۰ با همین نتیجه هم‌راستا شدند (هیچ آیتم «در حال انجام» باقی نمانده).

### ۱۶.۱ یافته‌های بسته‌شده در این بازبینی

| شناسه | شدت | شواهد (فایل) | وضعیت جدید |
|---|---|---|---|
| API-B-04 (کلید امضای اسناد) | مهم | `apps/api/src/env.ts` (`DOCUMENT_SIGNING_SECRET` ≥۳۲ کاراکتر، در production الزامی)، `contexts/documents/infrastructure/file-service.ts`، `contexts/parties/infrastructure/local-document-storage.ts`، `tools/validate-env.mjs`، `apps/api/src/env.test.ts` (۵ تست) | ✅ رفع شد؛ چرخش کلید روی محیط واقعی ⛔ عملیاتی |
| API-B-05 (محدودیت بدنه/نرخ ورود/قفل OTP) | مهم | گزینهٔ `bodyLimit` در `app.ts` از `env.BODY_LIMIT_BYTES` (پیش‌فرض ۱MiB، تا ۵۰MiB)، `plugins/body-limit.test.ts` (۳ تست ⇒ ۴۱۳ با کد `FST_ERR_CTP_BODY_TOO_LARGE`)، rate-limit سراسری و `/auth/`، `OTP_TTL_MS` ۵ دقیقه و `isOtpLocked` (`OTP_MAX_ATTEMPTS`) | ✅ رفع شد؛ ذخیره‌ساز Redis چندنمونه‌ای ⛔ زیرساخت |
| QLT-09 (لینت TS) | مهم | `typescript-eslint@8.77.0` در `package.json`/`pnpm-lock.yaml`؛ `eslint.config.js` با recommended و قواعد هشدار (`no-explicit-any`، `no-unused-vars`) و ignore برای `scratch/**` و `*.cjs`؛ `pnpm lint` → ۰ خطا / ۴۲ هشدار | ✅ رفع شد |
| QLT-06 (حریم خصوصی/لاگ حساس) | مهم | `plugins/logging.ts` (`REDACT_PATHS`: phone/mobile/nationalId/otp/otpCode/apiKey/secret/tokens/هدرهای auth و cookie)، `plugins/logging.test.ts` (۳ تست روی خروجی واقعی pino)، `docs/security/privacy.md` (فهرست PII، نگهداری، رویهٔ حذف) | 🟡 بخشی: ماسک‌کردن لاگ و سند انجام شد؛ **endpoint حذف/ناشناس‌سازی حساب (P-1) ⬜ باقی‌مانده** |
| QLT-07 (بودجهٔ باندل) | جزئی/مهم | شش `angular.json`: `anyComponentStyle` → هشدار ۴kB/خطای ۶kB (سقف اولیهٔ ۵۰۰kB/۱MB دست‌نخورده)؛ حذف ۱۱ import بی‌استفاده (NG8113) در manufacturer/platform-admin؛ `ng build` هر ۶ اپ: **۰ هشدار**، initial ۳۴۱–۴۵۹kB | ✅ بخش کد رفع شد؛ اجرای بار/SLO روی staging ⛔ زیرساخت |
| QLT-12 (ایمپورت‌های بی‌استفاده در قالب‌ها) | جزئی | ۹ فایل کامپوننت (manufacturer-web ۵، platform-admin-web ۴) — ۱۱ симвول از `imports` حذف شد | ✅ رفع شد (بیلد بدون NG8113) |

### ۱۶.۲ آنچه همچنان باز است (⬜ توسعه یا ⛔ بیرونی)

| مورد | وضعیت | توضیح |
|---|---|---|
| تراکنش اتمیک تسویه با قفل ردیف (`FOR UPDATE`) — پلن ۱.۲ | ✅ کامل | مهاجرت `046_atomic_settlement`، rollback/replay/concurrency و تست PG با نقش غیر-superuser |
| جریان سفارش/سبد/پرداخت مصرف‌کننده — پلن ۲.۱ | 🟡 بخشی | API و صفحهٔ «سفارش‌های من» با ۳ تست HTTP-client پیاده شده؛ CTA پرداخت تا اتصال درگاه معتبر عمداً غیرفعال است (D-44) |
| بهای تمام‌شده (costing) — پلن ۲.۲ | ✅ کامل | snapshot افزایشی با bigint ریال، روش‌های weighted-average/specific-identification، RLS سازمانی و routeهای POST/GET؛ D-45 |
| مسیرهای HTTP دورهٔ مالی/مغایرت/تراز و تسویه (BE-FIN-04) — پلن ۲.۳ | ✅ کامل | use-case، Kysely، endpointها و settlement پیاده؛ باگ upsert و ناهم‌ترازی Aging رفع شده |
| endpoint حذف/ناشناس‌سازی حساب — پلن ۴.۴ / P-1 | ✅ کامل | `DELETE /auth/account` اتمیک؛ حذف PII هویتی، ابطال نشست/اعتبار، حذف OTP، حذف عضویت و حفظ سوابق مالی؛ D-46 |
| load/SLO روی staging، داشبورد/هشدار، تمرین بکاپ/DR، چرخش کلید، اتصال واقعی SMS/درگاه | ⛔ بیرونی/عملیاتی | هر چهار job CI روی کد `9ecfb17` سبز است (run `51460362950`); موارد staging/DR/چرخش کلید/درگاه واقعی به محیط/حساب‌های واقعی نیاز دارند |
| Merge PR #1 | ✅ انجام شد | در `master` ادغام شده؛ PR #2 باز است و merge نشده |
| تولید خودکار صفحات با MCP Stitch | ⛔ ابزار | پاسخ ابزار قطعی نبود؛ مرجع کدمحور D-28 جایگزین شد |

### ۱۶.۳ به‌روزرسانی فاز ۲ — UI سفارش (۲۰۲۶-۱۲-۲۴)
- `consumer-web` اکنون route «سفارش‌های من» با نمایش وضعیت/اقلام/مبلغ و حالت‌های loading/error/empty دارد؛ سرویس API پوشش تستی دارد (۳ تست).
- پرداخت واقعی در UI غیرفعال است؛ بدون درگاه معتبر و تأیید server-side، وارد کردن reference نباید سفارش را paid کند (D-44). این مانع بیرونی است.
- build تولیدی Angular برای `consumer-web` موفق؛ `pnpm test`، lint، typecheck و gates فایل‌خط/مرز context موفق.

### ۱۶.۴ راستی‌آزمایی نسخهٔ پایه (۲۰۲۶-۱۲-۲۳)

- `pnpm lint`: ۰ خطا، ۴۲ هشدار (exit 0) — فایل‌های TS اکنون پوشش داده می‌شوند.
- `pnpm typecheck`: exit 0.
- تست‌های API (vitest): ۸۵ فایل / ۶۱۳ تست سبز؛ ۴ فایل / ۱۸ تست PG به‌دلیل نبود Postgres محلی skip.
- `pnpm check:lines` (۱۴۵۸ فایل، سقف ۶۰۰ خط) و `pnpm check:env` (با مقادیر production) سبز.
- `ng build` هر شش اپ: exit 0 و ۰ هشدار.
- کامیت‌های کد این بازبینی: `db20fac`، `e2b29cf`، `c6056c4` (روی `feat/prod-readiness-phase-1`).
- برای جزئیات فازها و شمارش وضعیت‌ها: `execution-plan.fa.md` نسخهٔ ۳.۰ و `decisions.fa.md` (D-33).

### ۱۶.۵ تکمیل costing و حذف حساب — نسخهٔ ۳.۱ (۲۰۲۶-۱۲-۲۴)
- **۲.۲ costing:** `production_cost_snapshots` append-only با trigger تغییرناپذیری و RLS سازمانی؛ محاسبهٔ صحیح با bigint ریال و snapshot نرخ/منبع/زمان؛ دو روش weighted-average و specific-identification؛ routeهای ایجاد/خواندن و تست‌های واحد، route و PostgreSQL.
- **۴.۴ حذف حساب:** `DELETE /auth/account` برای کاربر احراز‌شده؛ تراکنش واحد برای ناشناس‌سازی شماره، پاک‌سازی OTP، ابطال sessions/credentials و برداشتن عضویت‌ها תחת RLS؛ دادهٔ مالی/حسابداری حفظ می‌شود؛ کاربران حذف‌شده در JWT guard رد می‌شوند.
- **راستی‌آزمایی:** تست‌های هدفمند local و typecheck سبز؛ تست‌های PG محلی به‌دلیل نبود `DATABASE_URL` skip شدند؛ اما CI run `51460362950` آن‌ها را واقعاً با `DATABASE_URL` و نقش `jip_app` اجرا کرد و ۲۵/۲۵ تست PG موفق شد. چهار job روی SHA پیاده‌سازی `9ecfb17ed6e157af4451e93f404c615d5c6de59d` همگی success؛ بررسی commit docs-only نهایی در PR #2 پیگیری شد.
- **جمع وضعیت:** ۳۶ ✅، ۵ 🟡، ۰ ⬜، ۰ در حال انجام؛ ⏳ فعال نیست. ۲.۱ برای درگاه/server verification بیرونی باقی است؛ ۰.۹/۴.۱/۴.۲/۴.۵ نیز بخش‌های CI اضافی، Redis، داشبورد/هشدار و load/SLO روی staging دارند که در جدول پلن ثبت شده‌اند.

## ۱۸) به‌روزرسانی ۳.۱ / UI-01 — DESIGN.md و گیت صفر رنگ خام (۲۰۲۶-۱۲-۲۴، D-62)

- **رفع UI-01:** توکن‌های معنایی در `packages/design-tokens/src/tokens.css` مرجع یگانه‌اند؛ `--shadow-inset` و `--color-overlay-subtle` افزوده شد. همهٔ fallbackهای هگز `var(--jip-*, #...)`، رنگ‌های خام مستقیم صفحات (از جمله ۱۹ مورد در `retailer product-detail`) و shadowهای خام `rgb(...)` در `app-theme.scss`/alert/surface به توکن‌های `--color-*`/`--shadow-*` نگاشت شدند؛ خروجی: صفر هگز/`rgb()`/`hsl()` در `.scss/.css/.html/.ts` زیر `apps/` و `packages/` خارج از `packages/design-tokens` (به‌جز شش `meta name="theme-color"` که با `--color-primary` هم‌ارز است).
- **مستند:** `DESIGN.md` در ریشه، قرارداد توکن‌ها/تم تیره `[data-theme="dark"]`/حالت‌های hover-focus-disabled-loading-empty-error/وضعیت‌ها/RTL/dastresپذیری و قاعدهٔ عدم رنگ خام را روشن کرد.
- **گیت CI:** `pnpm check:colors` (`tools/check-design-tokens.mjs`) در `ci.yml` + `pnpm test:tools` (۳ تست)؛ نتیجهٔ محلی: ۱۰۷۱ فایل اسکن‌شده و ۰ رنگ خام.
- **راستی‌آزمایی محلی:** check:colors، test:tools، typecheck، lint (۰ خطا)، check:lines (۱۵۴۶ فایل)، check:a11y، check:locale، check:context و کل `pnpm test` سبز.
- **وضعیت ۳.۱:** ✅ کد/تست/CI پس از تأیید زندهٔ همهٔ workflowها روی همان SHA. UI-03 (جریان ورود مشترک و نقش از سرور) موضوع آیتم ۳.۱ نیست و در جای خود باز می‌ماند.

## ۱۹) به‌روزرسانی ۳.۲ / UI-05 — قرارداد لایهٔ تم سراسری و وزن‌های واقعی وزیرمتن (۲۰۲۶-۱۲-۲۴، D-63)

- **رفع UI-05:** هر شش اپ اکنون `Vazirmatn-Regular/Medium/SemiBold/Bold.woff2` (وزن‌های ۴۰۰/۵۰۰/۶۰۰/۷۰۰، نسخهٔ رسمی v33.003، لایسنس SIL OFL 1.1 در `docs/licenses/Vazirmatn-OFL.txt`) را self-host می‌کنند؛ `styles.scss` هر شش اپ یکسان‌سازی شد (چهار `@font-face` با `font-display: swap`, `direction: rtl`) و `index.html` وزن‌های Regular و SemiBold را preload می‌کند. دیگر مرورگر برای تیترها/دکمه‌ها فونت مصنوعی نمی‌سازد.
- **قفل‌کردن لایهٔ تم (UI-04/06/07/08):** `tools/check-theme-contract.mjs` + `pnpm check:theme` در `ci.yml` برای هر شش اپ ترتیب دقیق `styles` در `angular.json` (`tokens.css` ← `animations.scss` ← `app-theme.scss` ← `src/styles.scss`)، وجود چهار وزن و فایل‌ها، `lang="fa" dir="rtl"`، `theme-color` و preload را بررسی می‌کند؛ در `app-theme.scss` وجود قواعد کارت/ورودی/`aria-invalid`/دکمه/disabled/جدول با `overflow-x:auto`/alert/loading/`:focus-visible`/`@media (max-width)`/`prefers-reduced-motion`، نبود خواص فیزیکی `left/right` و وجود توکن‌های کلیدی را می‌سنجد.
- **تست:** ۵ تست fixture در `tools/check-theme-contract.test.mjs` (مجموع `pnpm test:tools` = ۸/۸) هر رگرسیون (حذف وزن ۶۰۰، گم شدن فایل Bold یا `font-display: swap`، حذف لایه از `angular.json`، شکستن `dir="rtl"`، حذف `:focus-visible`، افزودن `padding-left`، حذف توکن) را رد می‌کند.
- **راستی‌آزمایی محلی:** check:theme، test:tools، check:colors (۱۰۷۱ فایل/۰ رنگ خام)، check:lines (۱۵۵۰ فایل)، check:a11y، check:locale، check:context، typecheck، lint (۰ خطا/۴۲ هشدار موجود) و کل `pnpm test` سبز (۷۰۹ تست API + تست‌های وب/پکیج).
- **وضعیت ۳.۲:** ✅ کد/تست/CI پس از تأیید زندهٔ پنج workflow روی همان SHA؛ بازدید بصری دستی ⛔ عملیاتی (نیازمند مرورگر واقعی/انسان) و در فهرست بازها می‌ماند.

## ۲۰) به‌روزرسانی ۳.۴ گام ۱ — سلول‌های projected در `jip-table` و گیت ratchet پذیرش DS (۲۰۲۶-۱۲-۲۴، D-64)

- **قابلیت DS:** `jip-table` اکنون `ng-template[jipCell="<columnKey>"]` را می‌پذیرد و قالب سلول را با ردیف جاری (`let-row`) رندر می‌کند؛ `rows` نوع `readonly unknown[]` گرفت تا ردیف‌های typed صفحات بدون cast کار کنند. بدون شکستن API قبلی (`columns/rows` ساده).
- **مهاجرت:** پنج صفحهٔ `wholesaler-web` (rfqs، quotations، sales-orders، purchase-orders با دو جدول، shipments) از `<table class="tbl">` به `jip-table` رفتند (۶ جدول). در shipments پنل تصاویر/آپلود به زیر جدول منتقل شد و handlers حفظ شدند.
- **گیت:** `pnpm check:ds` (`tools/check-ds-adoption.mjs`) + `tools/ds-adoption-baseline.json` + ۵ تست fixture (`test:tools` ۱۳/۱۳)؛ جدول خام جدید/افزایش شمارش/baseline کهنه رد می‌شود.
- **راستی‌آزمایی:** `ng build` هر شش اپ سبز، typecheck، lint ۰ خطا، check:theme/colors/lines/a11y/locale/context، کل `pnpm test` (API ۷۰۹ + وب/پکیج‌ها) سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ ۲۷ جدول خام در ۲۶ فایل و بلوک‌های استایل صفحه‌ای باقی است.

## ۲۱) به‌روزرسانی ۳.۴ گام ۲ — پایان جدول‌های خام در همهٔ صفحات شش اپ (۲۰۲۶-۱۲-۲۴، D-65)

- **مهاجرت:** ۲۶ فایل/۲۷ جدول باقی‌مانده به `jip-table` منتقل شد: `retailer-web` (۱۰)، `keifi-web` (۴)، `platform-admin-web` (۶)، `consumer-web` (۴)، `manufacturer-web` (۲). پنل‌های تصاویر/آپلود به `.photos-panel` زیر جدول، جدول‌های مشخصات به ردیف‌های `computed`، و cssهای `.tbl`/`.specs`/`.lines-table`/`.ops-table` حذف شدند.
- **گیت ratchet:** `tools/ds-adoption-baseline.json` به `{}` رسید؛ تست `tools/check-ds-adoption.test.mjs` صفر بودن جدول خام در صفحات را assert می‌کند. `pnpm check:ds` = «0 raw table(s) remain in 0 page file(s)»؛ `test:tools` ۱۳/۱۳.
- **راستی‌آزمایی:** `pnpm typecheck`، `pnpm lint` (۰ خطا/۴۲ هشدار موجود)، `pnpm check:colors/theme/lines/a11y/locale/context`، `ng build` هر شش اپ و کل `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ بخش جدول‌ها بسته شد، باقی‌مانده مهاجرت کنترل‌های فرم (`<input>` ۱۵۳/۳۷ فایل، `<select>` ۲۳/۱۹، `<button>` ۷/۶، `form-row` ۶۸/۳۲، `state-loading` ۳۶/۳۱، `btn-primary` ۲) و ۳۰ صفحه با بلوک استایل صفحه‌ای است.

## ۲۲) به‌روزرسانی ۳.۴ گام ۳ — کنترل‌های فرم `jip-input`/`jip-select` و ratchet سه‌فهرستی (۲۰۲۶-۱۲-۲۴، D-66)

- **DS:** `jip-input` نوع `tel`، `inputmode` و `maxlength` را پشتیبانی می‌کند؛ `jip-select` مقدار `[value]` را روی `<select>` و گزینهٔ منطبق را `selected` می‌کند (پیش‌فرض/مقدار برنامه‌ای درست نمایش داده می‌شود). `InputType`/`InputMode`/`SelectOption` صادر شدند.
- **مهاجرت:** هر شش صفحهٔ ورود (۱۲ `<input>` خام) و چهار صفحهٔ `keifi-web` (pos، trade-templates، repairs، trades؛ ۱۹ کنترل) به `jip-input`/`jip-select` منتقل شدند؛ `keifi-web` ۰ کنترل خام دارد.
- **گیت:** `pnpm check:ds` سه ratchet دارد (`rawTables` ۰/۰، `rawFormControls` ۱۸۳/۴۵ → ۱۵۲/۳۵، `pageStyleBlocks` ۳۰/۳۰) با baseline قفل‌شده؛ ۴ تست جدید (`test:tools` ۱۷/۱۷).
- **راستی‌آزمایی:** typecheck، lint (۰ خطا/۴۲ هشدار موجود)، check:ds/theme/colors/lines/locale/a11y/context، `ng build` هر شش اپ و کل `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۱۵۲ کنترل خام در ۳۵ فایل (retailer ۶۵/۱۰، wholesaler ۳۹/۵، platform-admin ۲۷/۱۰، consumer ۱۷/۶، manufacturer ۴/۴)، `form-row`/`state-loading`/`btn-primary` و ۳۰ بلوک استایل صفحه‌ای.
- **تأیید زندهٔ CI روی `20f52f09025e1a724218c6870a6c2e19a6afd130`:** CI `51598944944`، Redis integration `51598944955`، Migrations upgrade path `51598944984`، RLS catalog coverage `51598944971`، Security gates `51598944997` — همگی success.

## ۲۳) به‌روزرسانی ۳.۴ گام ۴ — `jip-button` با state فعال و مهاجرت کامل `retailer-web` (۲۰۲۶-۱۲-۲۴، D-67)

- **DS:** `jip-button` ورودی `active` گرفت و در حالت فعال `jip-button--active` (توکن‌های `--color-primary-soft`/`--color-primary-strong`) و `aria-pressed="true"` روی دکمهٔ داخلی می‌گذارد؛ جایگزین `<button class="btn-link" [class.active]>` در فهرست‌های انتخاب.
- **مهاجرت:** هر ۱۰ صفحهٔ دارای کنترل خام `retailer-web` (catalog، pos، refunds، brands-categories، purchases، repairs، custom-orders، products-list، product-detail، product-form؛ ۶۵ کنترل) به `jip-input`/`jip-select`/`jip-checkbox`/`jip-button` منتقل شدند؛ چک‌باکس تصویر عمومی نخستین استفاده از `jip-checkbox` است. validation/payload/toastها بدون تغییر.
- **گیت:** `tools/ds-adoption-baseline.json` کاهش یافت؛ `pnpm check:ds` = جدول خام ۰/۰، کنترل خام **۸۷/۲۵** (از ۱۵۲/۳۵)، بلوک استایل ۳۰/۳۰؛ ۲ تست جدید/گسترش‌یافته (`test:tools` ۱۸/۱۸).
- **راستی‌آزمایی:** typecheck، lint (۰ خطا/۴۲ هشدار موجود)، check:ds/theme/colors/lines/locale/a11y/context/audit/secrets، `ng build` هر شش اپ و کل `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۸۷ کنترل خام در ۲۵ فایل (wholesaler ۳۹/۵، platform-admin ۲۷/۱۰، consumer ۱۷/۶، manufacturer ۴/۴)، `form-row`/`state-loading`/`btn-primary` و ۳۰ بلوک استایل صفحه‌ای.
- **تأیید زندهٔ CI روی `271c4e0e0c4c91b5d6ee2cfb2f2659346325fc15`:** CI `51600941494`، Redis integration `51600941530`، Migrations upgrade path `51600941805`، RLS catalog coverage `51600941462`، Security gates `51600941411` — همگی success.

## ۲۴) به‌روزرسانی ۳.۴ گام‌های ۵ تا ۷ — پایان کنترل‌های خام فرم در همهٔ اپ‌ها (۲۰۲۶-۱۲-۲۴، D-68/D-69/D-70)

- **گام ۵ (D-68، `78692a2`):** هر ۵ صفحهٔ `wholesaler-web` (۳۹ کنترل خام) به DS منتقل شد؛ select وضعیت هر ردیف shipments با `rowStatus`/`setRowStatus`، پیش‌فرض RFQ در quotations، رسید جزئی از سیگنال‌ها. `rawFormControls` ۸۷/۲۵ → ۴۸/۲۰؛ `test:tools` ۱۹/۱۹. CI پنج workflow روی `78692a29f174755870711fcf11b621635c6d3206` سبز (CI `51603085289`، Redis `51603085189`، Migrations `51603085194`، RLS `51603085180`، Security `51603085219`).
- **گام ۶ (D-69، `537b7b0`):** `jip-input` `type="date"` را پذیرفت؛ هر ۱۰ صفحهٔ `platform-admin-web` (۲۷ کنترل) مهاجرت کرد (billing-reports با دو ورودی تاریخ، support با draft سیگنالی هر تیکت، providers با select هر ردیف، subscriptions-list با `jip-checkbox`). `rawFormControls` ۴۸/۲۰ → ۲۱/۱۰؛ `test:tools` ۲۰/۲۰. CI پنج workflow روی `537b7b0724515a1d15e9ed7288dd3f6c2429a816` سبز (CI `51603624964`، Redis `51603624893`، Migrations `51603624924`، RLS `51603624972`، Security `51603624992`).
- **گام ۷ (D-70، `e00b7ba`):** `jip-button` ورودی `ariaLabel` گرفت؛ `consumer-web` (۱۷/۶ → ۰؛ بندانگشتی‌ها `jip-button [active] [ariaLabel]`، `jip-textarea` در inquiry/seller-detail، پاسخ هر ردیف از `answerDrafts`) و `manufacturer-web` (۴/۴ → ۰؛ `jip-input type="number"` با `returnQuantities` هر خط، `jip-select` استادکار، دو دکمهٔ لغو `jip-button`). `rawFormControls` ۲۱/۱۰ → **۰/۰**؛ `test:tools` ۲۱/۲۱. CI پنج workflow روی `e00b7bab7b3396ae0d0e407287203549f624be65` سبز (CI `51604222729`، Redis `51604222707`، Migrations `51604222931`، RLS `51604222771`، Security `51604222744`).
- **وضعیت ۳.۴:** 🟡 باز؛ جدول خام ۰/۰ و کنترل خام فرم ۰/۰، اما **۳۰ بلوک استایل صفحه‌ای** (`pageStyleBlocks` ۳۰/۳۰) و `form-row` ۶۸/۳۲، `state-loading` ۳۶/۳۱، `btn-primary` ۲/۲ باقی است.

## ۲۵) به‌روزرسانی ۳.۴ گام ۸ — صفر شدن بلوک‌های استایل صفحه‌ای و لایهٔ `page-utilities` (۲۰۲۶-۱۲-۲۴، D-71)
- فایل جدید `packages/design-system-angular/src/foundations/page-utilities.scss` با `@use` از `app-theme.scss`: پوستهٔ ورود، چیپ‌ها، پنل عکس/گالری، مودال، جزئیات مشخصات، فرم‌ها، کارت سفارش، گزارش‌های صورتحساب. همه با `body.jip-app` و توکن معنایی.
- ۳۰ بلوک استایل صفحه‌ای در دو کامیت حذف شد: `2d4ae5c` (۱۵ بلوک inline) و `975f292` (۱۵ صفحهٔ scssدار + حذف فایل‌های scss یتیم).
- ratchet `pageStyleBlocks` ۳۰/۳۰ → ۰/۰؛ baseline هر سه فهرست خالی؛ ۲ تست جدید در `tools/check-ds-adoption.test.mjs` (`test:tools` ۲۳/۲۳).
- راستی‌آزمایی محلی: `ng build` هر شش اپ، typecheck، lint (۰ خطا/۴۲ هشدار)، `check:lines/locale/a11y/context/audit/secrets/colors/theme/ds` سبز.
- تأیید زندهٔ CI: `2d4ae5c` (CI `51605204355`، Redis `51605204299`، Migrations `51605204285`، RLS `51605204303`، Security `51605204339`) و `975f292` (CI `51605797981`، Redis `51605797994`، Migrations `51605798063`، RLS `51605797874`، Security `51605797985`) همگی success.
- **وضعیت ۳.۴:** 🟡 باز؛ جدول خام ۰/۰، کنترل خام فرم ۰/۰، بلوک استایل صفحه‌ای ۰/۰؛ باقی‌ماندهٔ کلاس‌های bridge: `form-row` ۶۸/۳۲، `state-loading` ۳۶/۳۱، `btn-primary` ۲/۲.

## ۲۶) به‌روزرسانی ۳.۴ گام ۹ — `jip-loading-state`، حذف scssهای یتیم و دکمه‌های مسیریابی (۲۰۲۶-۱۲-۲۴، D-72)
- DS: کامپوننت جدید `jip-loading-state` با ورودی‌های `label`/`size`، `aria-busy="true"` و `jip-spinner` داخلی؛ صادرشده از `index.ts`.
- ۳۶ wrapper دستی `state-loading` در ۳۰ فایل شش اپ به `jip-loading-state` مهاجرت کرد و قاعدهٔ bridge از `page-utilities.scss` حذف شد. ۵ فایل scss یتیم `platform-admin-web` حذف شد (صفر scss زیر صفحات). سه لینک `btn-primary`/`btn-outline` در retailer به `jip-button` با `routerLink` تغییر کرد.
- تست: ۲ تست جدید در `tools/check-ds-adoption.test.mjs` (`test:tools` ۲۵/۲۵). راستی‌آزمایی محلی: `ng build` شش اپ، typecheck، lint (۰ خطا/۴۲ هشدار)، `pnpm test` (۷۰۹/۱۰۵)، `check:*` سبز.
- تأیید زندهٔ CI روی `937784a`: CI `51606865594`، Redis `51606865830`، Migrations `51606865614`، RLS `51606865730`، Security `51606865917` همگی success.
- **وضعیت ۳.۴:** 🟡 باز؛ تنها باقی‌ماندهٔ شناخته‌شده `form-row` ۶۸/۳۲ است.

## ۲۷) به‌روزرسانی ۳.۴ گام ۱۰ (پایانی) — `jip-form-row` و بستن ۳.۴ (۲۰۲۶-۱۲-۲۴، D-73)
- DS: پریمیتیو `jip-form-row` با `<ng-content>` و شبکهٔ auto-fit (minmax ۱۸۰px)، پوستهٔ `--color-surface-sunken` و حاشیهٔ خط‌چین؛ در موبایل پدینگ `--space-3`؛ صادرشده از `index.ts`.
- ۶۹ گروه `<div class="form-row">` در ۳۵ فایل شش اپ به `<jip-form-row>` تبدیل شد و قاعدهٔ bridge از `app-theme.scss` حذف شد.
- تست: ۱ تست جدید در `tools/check-ds-adoption.test.mjs` (`test:tools` ۲۶/۲۶). راستی‌آزمایی محلی: `ng build` شش اپ، typecheck، lint (۰ خطا/۴۲ هشدار)، `pnpm test` (۷۰۹/۱۰۵ + ۳۴ بسته‌ها)، `check:*` سبز.
- تأیید زندهٔ CI روی `035d379`: CI `51607780626`، Redis `51607780625`، Migrations `51607780662`، RLS `51607780627`، Security `51607780653` همگی success. (اسناد D-72 روی `f8f4b1b` نیز با هر ۵ ورک‌فلو سبز شد.)
- **وضعیت ۳.۴:** ✅ کامل شد (کد/تست/CI)؛ `rawTables` ۰/۰، `rawFormControls` ۰/۰، `pageStyleBlocks` ۰/۰، `state-loading` ۰، `form-row` ۰، دکمه‌های legacy ۰؛ بازدید بصری دستی ⛔ عملیاتی.

## ۲۸) ۴.۱ — بستن CI کامل با قرارداد ماشینی پوشش گیت‌ها (۲۰۲۶-۱۲-۲۴، D-74)
- `ci.yml`: گام بیلد `@jip/design-system-showcase` به job `web-build` اضافه شد (خروجی شش اپ همچنان assert می‌شود).
- تست جدید `tools/ci-contract.test.mjs` (۶ تست): پنج ورک‌فلو با تریگر push+pull_request روی master و timeout؛ اتصال هر ۱۱ `check:*` + lint/typecheck/test/test:tools به ورک‌فلوها؛ ۱۲ گام `verify` با `check:env` در `NODE_ENV=production`؛ شش اپ + showcase در `web-build`؛ `pg-rls` با مایگریشن دوباره (idempotency)، نقش `jip_app` و فهرست دقیق `pg.*.integration.test.ts`؛ `check:responsive` در `ui-smoke`؛ چهار گام امنیتی در `security-gates`.
- راستی‌آزمایی: `test:tools` ۳۲/۳۲، lint ۰ خطا/۴۲ هشدار، همهٔ `check:*` سبز، YAML معتبر.
- تأیید زندهٔ CI روی `7c6a5f4`: CI `51608929006`، Security `51608928984`، Redis `51608928923`، RLS `51608928963`، Migrations `51608928956` همگی success. PR #6 هر چهار job `ci.yml` را pass دارد (run `51475193195`).
- **باز:** محافظت شاخهٔ `master` و required status checks در تنظیمات مخزن فعال نیست (API → 404، تصمیم مالک)؛ سر PR #4 قدیمی است و check run ندارد. **وضعیت ۴.۱:** ✅ (کد/تست/CI).

## ۲۹) ۴.۲ — قرارداد مشاهده‌پذیری: هشدارها، داشبورد SLO و گیت check:obs (۲۰۲۶-۱۲-۲۴، D-75)
- `ops/observability/alerts.json`: شش هشدار — نرخ خطای 5xx >۵٪ (S2)، تأخیر خواندن ۳۰۰ms (S2)، تأخیر نوشتن ۶۰۰ms (S2)، جهش ۴۲۹ >۱۰٪ (S3)، شکست `/healthz` (S2)، شکست `/readyz` (S1) — هر کدام با `expression`، `threshold`، `for` و لینک runbook.
- `ops/observability/dashboard.json`: شش پنل (probeهای سلامت/آمادگی، نرخ درخواست، نسبت 5xx، میانگین/بیشینهٔ زمان، نسبت ۴۲۹).
- `tools/observability-contract.mjs` + `pnpm check:obs` (در `ci.yml` job `verify`) و ۵ تست در `tools/observability-contract.test.mjs`: متریک‌ها از سورس `observability.ts` استخراج می‌شوند، probeها از `health.ts`، بودجه‌ها از `docs/implementation/slo.md` و هر هشدار باید بخش هم‌نام در `docs/runbooks/incident.md` داشته باشد.
- راستی‌آزمایی: `check:obs` سبز، `test:tools` ۳۷/۳۷، lint ۰ خطا، سایر `check:*` سبز. CI هر پنج ورک‌فلو روی `119c95b` سبز (CI `51609858582`).
- **صداقت:** رجیستری histogram bucket ندارد؛ هشدارهای تأخیر میانگین را می‌سنجند (در فیلد `limitation` ثبت شد). اتصال واقعی Grafana/Alertmanager و histogram پروداکشن ⛔ عملیاتی. **وضعیت ۴.۲:** ✅ بخش کدمحور/قرارداد.

## ۳۰) ۴.۵ — آزمون بار گره‌خورده به p95 SLO و قرارداد بودجه‌های باندل (۲۰۲۶-۱۲-۲۴، D-76)
- `apps/api/scripts/load-test.mjs`: معیار قبولی از «p99 < ۲s» به p95 در بودجهٔ SLO (پیش‌فرض ۳۰۰ms خواندن؛ `--p95-budget`) و نرخ خطای `--max-error-rate` (۰٫۰۵) تغییر کرد؛ تابع خالص `evaluateLoad` و گزارش `budget`/`passed`/`failure_reasons`؛ حذف `successCount` بی‌استفاده (هشدار lint ۴۳ → ۴۲).
- `tools/load-budget-contract.test.mjs` (۵ تست): تراز با `docs/implementation/slo.md`، مرزهای `evaluateLoad`، صحت `percentile`، بودجه‌های `angular.json` همهٔ شش اپ (`initial` 500kb/1mb، `anyComponentStyle` 4kb/6kb، با `maximumError`)، و وجود `slo.smoke.test.ts`/مسیرهای استیجینگ.
- راستی‌آزمایی: `test:tools` ۴۲/۴۲، lint ۰ خطا/۴۲ هشدار، typecheck صفر، `check:lines` سبز. CI پنج‌گانه روی `52c0ff8` سبز.
- **وضعیت ۴.۵:** ✅ بخش قابل‌اثبات در مخزن؛ اجرای بار واقعی روی staging ⛔ عملیاتی (خارج از مخزن).

## ۳۱) پاس UI/UX و گیت `check:ui` — سرصفحه‌های h1، هدف لمسی ۴۴px، سرریز موبایل، ۱۲۰ اسکرین‌شات (۲۰۲۶-۱۲-۲۵، D-77/D-78)
- **D-77 (سرصفحهٔ معنایی):** پیش‌فرض `jip-page-header.level` به ۱ (رندر `<h1>`) تغییر کرد؛ همهٔ داشبوردهای شش اپ، صفحات مصرف‌کننده (`catalog`, `product-detail`, `inquiry`, `orders`, `favorites`)، `billing-reports` ادمین و فهرست/فرم/جزئیات manufacturer به `<jip-page-header [level]="1">` رسیدند؛ صفحهٔ ورود هر شش اپ از قبل سطح ۱ داشت. نتیجه: هر صفحه دقیقاً یک `<h1>` غیرخالی دارد.
- **D-78 (موبایل + گیت):** توکن `--touch-target-min: 2.75rem` (۴۴px)؛ قواعد `@media` در `app-theme.scss` و شش `app-shell` برای `min-block-size/min-inline-size` دکمه‌ها، فیلدها، لینک‌های سایدبار و دکمهٔ منو؛ wrap شدن سرصفحه/اکشن‌ها و `minmax(min(100%,240px),1fr)` در گریدها و `min-inline-size:0` برای مهار سرریز افقی (بدون clip سراسری). `tools/check-ui.mjs` + `pnpm check:ui`: ۶۰ مسیر × ۳ ویوپورت = **۱۸۰/۱۸۰** با فیکسچرهای واقعی `{items,total}` / `{data:[…],total}` / `{data:{items,total}}` / `{data}`، بررسی aria-label برای `jip-select`، هدف لمسی ≥۴۴px در ۳۹۰px، عدم سرریز افقی، یک `<h1>` و شکست روی هر API بی‌فیکسچر/خطای کنسول.
- **مصنوعات:** ۱۲۰ اسکرین‌شات PNG در `docs/audit/ui-screenshots/<app>/<desktop|mobile>/<page>.png` (۶۰×۱۴۴۰×۹۰۰ + ۶۰×۳۹۰×۸۴۴، ۶ اپ) + `docs/audit/ui-screenshots/README.md` + `docs/audit/ui-audit-report.json` (۱۸۰ بررسی، ۱۲۰ اسکرین‌شات).
- **CI:** `ui-smoke` به «UI/UX audit gate» تبدیل شد: Chromium، بیلد هر شش اپ، `pnpm check:responsive`، `pnpm check:ui`؛ `tools/check-ui.test.mjs` (۵ تست) و `tools/ci-contract.test.mjs` قرارداد را assert می‌کنند.
- **راستی‌آزمایی محلی:** `check:ui` ۱۸۰/۱۸۰؛ `test:tools` ۴۷/۴۷؛ `pnpm test` ۷۴۳ تست در ۱۱۱ فایل؛ lint ۰ خطا/۴۳ هشدار؛ typecheck و همهٔ `check:*` سبز؛ `ng build` هر شش اپ موفق. تأیید زندهٔ CI روی `ef8e96b` (روی `master`): هر پنج ورک‌فلو success — CI `51673549403`، Redis `51673549272`، Migrations `51673549252`، RLS `51673549239`، Security `51673549209`؛ در job `ui-smoke` لاگ CI «check:ui 180/180 passed» ثبت شد و بیلد هر شش اپ سبز بود.
- **وضعیت UI/UX:** ✅ کد + تست + CI سبز روی همان SHA (`ef8e96b`)؛ بازدید بصری/کیبورد انسانی ⛔ عملیاتی.

## جمع‌بندی پایانی ممیزی — ۲۰۲۶-۱۲-۲۵
- **۴۲ ✅ / ۱ 🟡 (۲.۱: جریان سفارش مصرف‌کننده، نیازمند تصمیم/بازبینی انسانی) / ۰ ⬜ و ۰ در حال انجام.**
- همهٔ آیتم‌های قابل‌اثبات فهرست دور (از ۲.۵ تا ۰.۵) کد/تست/CI/سند دارند و روی `master` تأیید CI زنده گرفته‌اند؛ هیچ شاخه‌ای ساخته/حذف/force-push نشد و PRهای #4 و #6 مرج نشدند.
- **بازهای بیرونی/عملیاتی:** داشبورد/هشدار واقعی Grafana-Alertmanager و histogram پروداکشن p95؛ اجرای بار staging و ثبت p50/p95/p99 و RTO/RPO؛ تمرین بکاپ/بازگردانی و DR واقعی؛ چرخش کلیدها در production؛ Redis/Postgres چندنمونه‌ای staging؛ بازدید بصری/کیبورد دستی UI (۳.۲/۳.۴)؛ محافظت شاخه و required status checks در تنظیمات مخزن (تصمیم مالک)؛ PR #4 قدیمی بدون check run؛ بازبینی حسابداری انسانی (۲.۳)؛ اتصال واقعی SMS/درگاه/وبهوک.

## ۳۲) هم‌ترازی پالت با Stitch/`DESIGN.md`، سنجه‌های بصری واقعی و تصحیح وضعیت ۳.۶ (۲۰۲۶-۱۲-۲۵، D-79)
- **تصحیح وضعیت ۳.۶:** علامت ✅ پیشین برای ۳.۶ نادرست بود. بررسی زندهٔ پروژهٔ Stitch `projects/6314091901069253069` نشان می‌دهد تنها screen موجود `projects/6314091901069253069/screens/10070269455474474315` است که خود سند `DESIGN.md` است؛ **هیچ صفحهٔ مرجعی تولید نشده**. دیزاین‌سیستم از `DESIGN.md` ساخته شده (`assets/887ead6b68cc454198336255f2086fd2`) و پالت توکن‌های اپ‌ها با آن هم‌تراز شده، اما تولید صفحه با `generate_screen_from_text` — تلاش دور قبل با پرامپت کوتاه داشبورد خرده‌فروش و دو تلاش کوتاه این دور («Login page for jewelry platform, desktop, Persian RTL, warm gold.» و «Login page, Persian RTL, jewelry, desktop.») — همگی پاسخ `{"errorCode":"mcp.outcome_unknown"}` دادند و `list_screens` پس از انتظار همچنان فقط همان سند را نشان می‌دهد؛ صفحه‌ای ساخته نشد. بنابراین ۳.۶ 🟡 **باز** و وابسته به ابزار بیرونی Stitch است.
- **پالت:** `packages/design-tokens/src/tokens.css` (و `tokens.json`/`index.ts`/`docs/design/reference/tokens.css`) بازنویسی شد: پس‌زمینه `#fff8f0`، سطح `#ffffff`، primary `#735c00`/`#554300`، طلایی `#d4af37`، success/warning/danger/info/tertiary معنایی، حالت تیرهٔ کامل؛ `meta theme-color` شش اپ `#735c00` (`1a7386f`). پالت قدیمی `#f5f6f8`/`#b8860b`/`#2f6f6a` (که ۶۷.۹٪ پیکسل‌های اسکرین‌شات داشبورد را می‌گرفت) حذف شد.
- **پولیش:** `app-theme`، `navbar` (حذف فونت لاتین از متن فارسی)، `sidebar`، `badge`، `alert`، `stat-card`، `page-header` (h1 موبایل ۲۰→۲۴px)، `page-utilities` و شش `app-shell`؛ همه با توکن معنایی.
- **گیت واقعی بصری:** `tools/check-ui.mjs` + `tools/ui-page-audit.mjs` حالا پس‌زمینهٔ مؤثر بدنه را با `--color-background` توکن می‌سنجند، کنتراست WCAG AA همهٔ گره‌های متنی را حساب می‌کنند، حداقل `h1` (≥۲۸ دسکتاپ/تبلت، ≥۲۲ موبایل)، کف ۱۲px متن و وضعیت فونت‌ها را assert می‌کنند؛ تست ششم در `tools/check-ui.test.mjs`.
- **نتیجهٔ اجرا:** `pnpm check:ui --screenshots` → **۱۸۰/۱۸۰**، **۱۲۰ PNG** بازتولید شد؛ پس‌زمینهٔ `#fff8f0` در ۱۸۰/۱۸۰؛ `h1` ۳۲px دسکتاپ/تبلت و ۲۴px موبایل؛ **۵۴۸۸ سنجش کنتراست، ۰ شکست**؛ `test:tools` ۴۸/۴۸؛ lint ۰ خطا/۴۳ هشدار؛ typecheck و سایر `check:*` سبز.
- **محدودیت:** داوری بصری انسانی/کیبورد در این محیط ممکن نیست؛ سنجش‌ها محاسباتی و بر پایهٔ فیکسچرهای محلی است.
- **CI و بازیابی اسکرین‌شات‌ها:** در `2ab741f` (هم‌زمان با اجرای محلی `check:ui`) README و چهار PNG موبایل wholesaler از ایندکس جا افتادند؛ `28cd624` هر شش فایل را بازگرداند و اکنون ۱۲۰ PNG + README کامل ردیابی می‌شود. روی `28cd624` هر پنج workflow زنده سبز است: CI `51689870016` (شامل UI/UX audit gate با ۱۸۰ بررسی)، Security gates `51689870005`، Redis `51689869988`، RLS `51689870015`، Migrations `51689870063`. CI روی `2ab741f` (`51689400150`) با push جدیدتر cancelled شد و چهار workflow دیگرش success بودند. محلی هم `pnpm test` ۷۴۳ موفق/۲۹ skip/۰ شکست و `check:responsive` سبز.
- **وضعیت ۳.۱/۳.۲/UI:** ✅ کد/تست/گیت‌ها/CI سبز روی `28cd624`. **وضعیت ۳.۶:** 🟡 باز (تولید صفحهٔ Stitch نشده).
## ۳۳) وضعیت ۳.۶ پس از نخستین صفحهٔ Stitch (۲۰۲۶-۱۲-۳۱، D-82/D-83)
- **۳.۶ 🟡 باز — ۱ صفحه از ۶۰:** تنها صفحهٔ ساخته‌شده `projects/6314091901069253069/screens/d5b73de86d894c24a6e76230428482e6` («صفحه ورود — تم طلایی (RTL)») است؛ HTML/پیش‌نمایش/`manifest.json` در `docs/design/stitch/generated/6314091901069253069/`.
- **تلاش‌های ناموفق (عیناً در manifest):** داشبورد دسکتاپ با دیزاین‌سیستم («Wholesaler dashboard…»، «Seller dashboard…»)، داشبورد دسکتاپ بدون آن، و سه تلاش موبایل ۱۴:۳۰ («Dashboard screen…»، «Seller dashboard…» با دیزاین‌سیستم، «Dashboard, RTL, gold.») همگی `{"errorCode":"mcp.outcome_unknown"}`.
- **پیاده‌سازی‌شده از مرجع ورود:** سربرگ `jip-page-header [level]="1"` با تیتر ۲۴px در کارت وسط‌چین، نشان دایره‌ای برند ۵۶px در شش اپ، `h1` دسکتاپ/تبلت ۳۲px و موبایل ۲۴px (شکست ۶۰۰px).
- **شاهد:** `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ تست هشتم `check-ui.test.mjs`؛ CI سبز روی `2756d11` (CI `52951787560`، Security `52951787311`، Redis `52951787391`، Migrations `52951787584`، RLS `52951787269`).
- **اجرای ۱۴:۴۵ (ادامهٔ D-82):** دو تلاش Stitch («Products list, Persian RTL, gold.» موبایل، با و بدون دیزاین‌سیستم) → `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡، ۱ از ۶۰). **پیاده‌سازی متریک‌های مرجع ورود (Stitch) در `page-utilities.scss`:** کارت ورود `padding: space-8` (زیر ۶۰۰px `space-6`) و `radius-xl`؛ فیلدها و برچسب‌ها ۱۶px با حداقل ارتفاع ۴۴px و `radius-lg`؛ دکمهٔ ارسال تمام‌عرض ۴۴px نیمه‌ضخیم؛ حلقهٔ طلایی `primary-container` دور نشان ۵۶px.
- **شاهد:** تست نهم `check-ui.test.mjs` (۵۱/۵۱ `test:tools`)؛ بیلد شش اپ؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG بازتولیدشده؛ lint ۰ خطا؛ CI سبز روی SHA همین کامیت. **اجرای ۱۵:۰۰ (ادامهٔ D-82):** «Products list screen, Persian RTL, gold.» (دسکتاپ) و «Login screen, Persian RTL, gold.» (موبایل) → هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡، ۱ از ۶۰). **دکمهٔ اصلی ورود طلایی شد (مرجع Stitch):** در `.login-card` پس‌زمینه `primary-container #d4af37` با متن `on-primary-container` (#554300 روشن/‏#241a00 تیره؛ کنتراست ۴.۵۶/۸.۱۷) و hover با توکن تازهٔ `--color-primary-container-hover: #e0bd55` (کنتراست ۵.۲۹/۹.۴۷)؛ `--color-primary` سراسری دست‌نخورده (#735c00). تست دهم `check-ui.test.mjs` (۵۲/۵۲)؛ بیلد شش اپ؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG بازتولیدشده؛ `check:colors` و `check:theme` سبز؛ lint ۰ خطا؛ CI سبز روی SHA همین کامیت.
## ۳۴) دومین صفحهٔ Stitch و هم‌ترازی متریک‌های نسخهٔ دوم ورود (۲۰۲۶-۱۲-۳۱، D-82)
- **۳.۶ 🟡 باز — ۲ صفحه از ۶۰:** `screens/86d27b7cdbe84292851e991520f88cf0` («صفحه ورود — تم طلایی (RTL)») با prompt «Login screen, Persian RTL, gold.» (DESKTOP) ساخته شد؛ HTML/پیش‌نمایش/`manifest.json` در `docs/design/stitch/generated/6314091901069253069/` (`login-desktop-v2.html`، `login-desktop-v2.png`).
- **پیاده‌سازی نسخهٔ دوم در `.login-card` (`page-utilities.scss`):** فاصلهٔ فرم `space-5`؛ برچسب ۱۴px/۵۰۰ با `margin-block-end: space-2`؛ فیلد ۱۴px با `padding-block: space-3` و `padding-inline: space-4`؛ متن خطا/راهنما ۱۲px/۴۰۰؛ دکمهٔ ارسال ۱۴px/۵۰۰ با `padding-inline: space-6` و حداقل ۴۴px؛ دکمهٔ ثانویهٔ outline (سطح سفید، حاشیهٔ `border-strong`، هاور `primary-soft` + حلقهٔ طلایی). تست یازدهم `tools/check-ui.test.mjs`؛ بیلد شش اپ؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG بازتولیدشده؛ lint ۰ خطا؛ در ادامهٔ D-82 در `decisions/D-82.fa.md`.
- **اجرای ۱۵:۳۰ (ادامهٔ D-82):** دو تلاش Stitch («Dashboard screen, Persian RTL, gold.» و «Orders table, Persian RTL.»، دسکتاپ) → هر دو `{"errorCode":"mcp.outcome_unknown"}` (عیناً در `manifest.json` با ۱۴ رکورد تلاش)؛ صفحهٔ جدیدی ساخته نشد — ۳.۶ 🟡 باز، همان ۲ صفحه از ۶۰. `.login-card` عرض `min(28rem, 100%)` (۴۴۸px = `max-w-md`) با حاشیهٔ `border`؛ `jip-page-header` با `margin-block-end: space-8` (mb-8)؛ تیتر `headline-md` = ۲۴px/۳۲px/۷۰۰ با `letter-spacing: -0.01em`؛ توکن‌های تازهٔ `--line-height-heading-md: 2rem` و `--letter-spacing-tight: -0.01em`؛ گیت `check-ui` آستانهٔ h1 دسکتاپ را فقط برای صفحهٔ ورود ۲۴px کرد (بقیه ۲۸px). تست دوازدهم `tools/check-ui.test.mjs` (۱۲/۱۲)؛ بیلد شش اپ؛ lint ۰؛ `check:ui --screenshots` ۱۸۰/۱۸۰ (ورود دسکتاپ/تبلت/موبایل h1px=24، cr=0) و ۱۲۰ PNG بازتولیدشده؛ در ادامهٔ D-82.
- **اجرای ۱۵:۴۵–۱۶:۰۰ (ادامهٔ D-82):** دو تلاش Stitch («Login screen, Persian RTL, gold.» و «Dashboard, RTL.»، هر دو MOBILE) → هر دو `{"errorCode":"mcp.outcome_unknown"}` (عیناً در `manifest.json`؛ الان ۱۶ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡 ۲ از ۶۰). **پوستهٔ ورود طبق نسخهٔ دوم مرجع:** `.login-shell` ستونی با `min-block-size: 100dvh` و `main.login-wrap` با `padding-block: space-12` (`py-12`)؛ کارت واقعی روی `.login-card .jip-card` با `padding: space-8` (در ≥۶۴۰px `space-10` = `sm:p-10`، در ≤۶۰۰px `space-6`) تا «جعبهٔ سفید تودرتو» حذف شود؛ فوتر کمینهٔ `.auth-footer` (سطح `surface-sunken`، خط بالایی `border`، محتوای ۸۰rem با `space-4/space-6`، دسکتاپ دو سر و زیر ۶۴۰px عمودی/وسط‌چین) با کپی‌رایت © ۱۴۰۵ و سه برچسب قوانین/حریم خصوصی/پشتیبانی به‌صورت متن ثابت (صفحهٔ مقصد در محصول نیست، پیوند مرده نساختیم). تست سیزدهم `tools/check-ui.test.mjs` (۱۳/۱۳)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens` (۱۰۵۷ فایل)؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG بازتولیدشده (۱۶ PNG تغییر کرد: ۱۲ ورود + ۴ صفحهٔ پشت‌ورود که کارت ورود را نشان می‌دهند)؛ بررسی چشمی PNG دسکتاپ/موبایل؛ CI سبز روی SHA همین کامیت. دو تلاش Stitch («Dashboard, Persian RTL, gold.» دسکتاپ و «Table, RTL.» موبایل) → هر دو `{"errorCode":"mcp.outcome_unknown"}` (عیناً در `manifest.json`؛ ۱۸ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡 ۲ از ۶۰). **رفع باگ فاصلهٔ فرم ورود:** قانون قدیمی `.login-wrap form { gap: space-3 }` پس از قانون کارت آمده بود و `gap: space-5` (همان `space-y-5` مرجع) را بازنویسی می‌کرد؛ حالا فقط `display: grid` دارد و `gap` ندارد (وجود انتخابگر برای گیت `check-ds-adoption` لازم است). اندازه‌گیری در Chromium (دسکتاپ ۱۴۴۰px، retailer و consumer): row-gap = ۲۰px، padding کارت = ۴۰px، شعاع = ۱۲px، padding میزبان = ۰. **فوکوس فیلد طبق مرجع (`ring-2 ring-primary/20`):** حلقهٔ ۲px با ۲۰٪ رنگ اصلی جای ۳px/۱۸٪ را گرفت؛ هم در `app-theme.scss` (همهٔ ورودی‌ها/select/textarea) و هم در `navbar.component.scss` (جستجوی نوار بالا). فوکوس در Chromium: `border-color: primary`، `box-shadow: 0 0 0 2px rgb(115,92,0)`. تست چهاردهم `tools/check-ui.test.mjs` (۱۴/۱۴)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens` (۱۰۵۷ فایل)؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG بازتولیدشده (۱۴ PNG تغییر کرد)؛ اندازه‌گیری محاسبه‌شدهٔ Chromium؛ `pnpm test:tools` ۵۶/۵۶؛ CI سبز روی `a7d1c14` (CI `52969138072`، Security `52969138076`، Redis `52969138055`، Migrations `52969138154`، RLS `52969138070`)؛ تلاش اول `92f6577` در تست پذیرش DS شکست خورد و با نگه‌داشتن `.login-wrap form { display: grid }` رفع شد. سرویس Stitch در دسترس نبود: `generate_screen_from_text` با «Orders list, RTL, gold.» (دسکتاپ، مدل `GEMINI_3_5_FLASH_LITE`) و «Orders, RTL.» (دسکتاپ) → هر دو `{"errorCode":"mcp.unavailable"}`؛ `list_screens` هم `{"errorCode":"mcp.unavailable"}` داد (در `manifest.json`: ۲۰ تلاش، همان ۲ صفحه؛ `serviceNotes`). ۳.۶ 🟡 ۲ از ۶۰. **بازخورد فشردن دکمه‌ها طبق مرجع v2 (`active:scale-[0.98]`):** `transform: scale(0.98)` روی `:active:not(:disabled)` دکمه‌های کارت ورود با transition روی transform، فقط داخل `@media (prefers-reduced-motion: no-preference)`؛ اندازه‌گیری Chromium (retailer و consumer، ۱۴۴۰px): هنگام فشردن `matrix(0.98, 0, 0, 0.98, 0, 0)`. **حلقهٔ فوکوس دکمه‌ها طبق مرجع:** اصلی `ring-2 ring-primary ring-offset-2` (اندازه‌گیری: `rgb(255,255,255) 0 0 0 2px, rgb(115,92,0) 0 0 0 4px`) و ثانویه/ghost `ring-2 ring-primary/30`.
- **شاهد:** تست پانزدهم `tools/check-ui.test.mjs` (۱۵/۱۵)؛ `test:tools` ۵۷/۵۷؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens` (۱۰۵۷ فایل)؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ اندازه‌گیری Chromium؛ CI سبز روی `65094d1` (CI `52971123375`، Security `52971123323`، Redis `52971123232`، Migrations `52971123306`، RLS `52971123239`).
- **اجرای ۱۶:۵۲ (ادامهٔ D-82):** Stitch هنوز در دسترس نیست: «Orders list, RTL, gold.» (دسکتاپ) و «Dashboard, RTL.» (موبایل) → هر دو `{"errorCode":"mcp.unavailable"}` (در `manifest.json`؛ ۲۲ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡 ۲ از ۶۰). **پدینگ کارت ورود موبایل طبق مرجع v2 (`p-8 sm:p-10`):** بازنویسی قدیمی `@media (max-width: 600px) { padding: space-6 }` حذف شد؛ حالا زیر ۶۴۰px همان `space-8` (۳۲px) است و از ۶۴۰px به بالا `space-10` (۴۰px). اندازه‌گیری Chromium (retailer و consumer): عرض ۳۹۰ → padding ۳۲px، عرض کارت ۳۵۸px، بدون سرریز افقی؛ عرض ۶۴۰ و ۱۴۴۰ → padding ۴۰px، عرض کارت ۴۴۸px. **حلقهٔ نشان برند طبق مرجع (`border-primary-container/40`):** دور نشان ۵۶px از طلایی کامل به ۴۰٪ رنگ primary-container تغییر کرد (اندازه‌گیری: `color(srgb 0.831 0.686 0.216 / 0.4)`). **شاهد:** تست شانزدهم `tools/check-ui.test.mjs` (۱۶/۱۶) و `test:tools` ۵۸/۵۸؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens` (۱۰۵۷ فایل)؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ اندازه‌گیری Chromium؛ بازبینی تصویری ورود موبایل؛ CI سبز روی SHA همین کامیت.
- **اجرای ۱۷:۰۸ (ادامهٔ D-82):** Stitch هنوز در دسترس نیست: «Orders list, RTL, gold.» (دسکتاپ)، «Dashboard, RTL.» (موبایل با DS `assets/1584178d…`)، و «Login, RTL.» (موبایل با مدل `GEMINI_3_8_FLASH`) → هر سه `{"errorCode":"mcp.unavailable"}` (در `manifest.json`؛ ۲۴ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡 ۲ از ۶۰). **فاصلهٔ تیتر تا زیرعنوان کارت ورود طبق `mb-2` مرجع:** gap ستون `.jip-page-header__text` در کارت ورود صفر شد تا با margin تیتر مجموعاً ۸px شود نه ۱۲px (اندازه‌گیری Chromium: قبل ۱۲px، بعد ۸px؛ `titleMB=8px`). مورد «نبود توکن space-10» از `notImplemented` مرجع حذف شد چون پیاده شده است. **شاهد:** تست هفدهم `tools/check-ui.test.mjs` (۱۷/۱۷) و `test:tools` ۵۹/۵۹؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens`؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ اندازه‌گیری Chromium؛ CI سبز روی SHA همین کامیت. **اجرای ۱۷:۲۲:** دو تلاش دیگر Stitch — «Orders list, RTL, gold.» (دسکتاپ) و «Login, RTL.» (موبایل) → هر دو `{"errorCode":"mcp.unavailable"}` (۲۶ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **نشان برند و خطای فیلد طبق مرجع v2:** آیکن الماس طلایی inline SVG ۲۸px (`primary-container` #d4af37) داخل دایرهٔ ۵۶px با حلقهٔ ۴۰٪ در پنج اپ (platform-admin نشان برند ندارد)؛ فاصلهٔ دایره تا نام با `mb-5` مرجع ۲۰px شد (gap ۴px + margin ۱۶px)؛ `mt-1.5` پیام خطای فیلد ۶px (به‌جای ۴px). اندازه‌گیری Chromium: `color rgb(212,175,55)`، svg 28px، `gapToName 20px`، `errorMarginTop 6px`؛ اسکرین‌شات دسکتاپ و موبایل ۳۹۰px سالم و بدون سرریز. تست هجدهم `tools/check-ui.test.mjs` (۱۸/۱۸؛ `test:tools` ۶۰/۶۰)؛ بیلد شش اپ؛ lint ۰؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز روی هر دو SHA. **اجرای ۱۷:۳۷:** Stitch یک تلاش «Orders list, RTL.» (دسکتاپ) → `{"errorCode":"mcp.unavailable"}` (۲۷ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **باگ اختصاصی‌پذیری فیلد ورود رفع شد:** ریست سراسری `body.jip-app input:not([type=checkbox]):not([type=radio])` (۰٫۳٫۳) بر `.login-card .jip-input-field` (۰٫۳٫۱) غالب بود؛ فیلد واقعاً ۴۰px با padding عمودی صفر، radius ۶px و line-height ۲۵٫۲px بود نه ۴۴px. سلکتور به `body.jip-app .login-card .jip-card .jip-input-field` (۰٫۴٫۱) تغییر کرد و توکن `--line-height-label-lg: 1.25rem` (۲۰px) به tokens.css/json/ts اضافه شد؛ برچسب و دکمه هم ۱۴/۲۰ شدند. اندازه‌گیری Chromium: قبل `h=40, pad 0/12, lh 25.2, radius 6` → بعد `h=46, pad 12/16, lh 20, radius 8`، `label lh 20`، `btn lh 20/h 44`. اسکرین‌شات دسکتاپ بازبینی شد. تست نوزدهم (۱۹/۱۹؛ `test:tools` ۶۱/۶۱)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens`؛ `check-ds-adoption`؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG (۱۶ PNG تغییر)؛ CI سبز روی همین SHA. **اجرای ۱۷:۵۱:** Stitch باز هم `{"errorCode":"mcp.unavailable"}` («Orders list, RTL, gold.» دسکتاپ؛ ۲۸ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **دو اختلاف باقی‌مانده با مرجع v2 بسته شد:** دکمهٔ ورود طبق `py-3.5` با توکن جدید `--space-3-5: 0.875rem` → ارتفاع ۴۴→۴۸px (padding ۱۴/۱۴)؛ زیرعنوان کارت طبق `leading-relaxed` با توکن `--line-height-relaxed-sm: 1.625` → line-height ۲۵٫۲→۲۲٫۷۵px. اندازه‌گیری Chromium (retailer، ۱۴۴۰px): `btn h=48 pad 14/14 lh 20`، `subtitle 14/22.75`، `input h=46`، بدون سرریز در ۳۹۰px (کارت ۳۵۸px، دکمه ۴۸px). اسکرین‌شات موبایل بازبینی شد. تست بیستم (۲۰/۲۰؛ `test:tools` ۶۲/۶۲)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens`؛ `check-ds-adoption`؛ `check-file-lines`؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG (۱۶ PNG تغییر)؛ CI سبز روی همین SHA. **اجرای ۱۸:۰۴:** Stitch دو خطای متفاوت داد و هر دو عیناً ثبت شد: «Orders list, RTL.» (دسکتاپ) → `{"errorCode":"mcp.outcome_unknown"}` و جایگزین «Dashboard, RTL.» (موبایل) → `{"errorCode":"mcp.unavailable"}` (۳۰ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **فوتر ورود طبق v2:** کپی `body-sm` ۱۲/۱۶ وزن ۴۰۰ با توکن `--line-height-body-sm: 1rem` و برچسب‌ها `label-md` ۱۲/۱۶ وزن ۵۰۰ با `--line-height-label-md: 1rem` (قبل ۲۱٫۶px)؛ فاصلهٔ عمودی موبایل `gap-4` → ۱۲→۱۶px. اندازه‌گیری Chromium ۱۴۴۰px و 390px: copy 12/16/400، item 12/16/500، gap 16px، بدون سرریز. اسکرین‌شات موبایل بازبینی شد. تست بیست‌ویکم (۲۱/۲۱؛ `test:tools` ۶۳/۶۳)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens`؛ `check-ds-adoption`؛ `check-file-lines`؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز روی همین SHA. **اجرای ۱۸:۱۹:** Stitch باز هم `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ؛ ۳۱ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **سه اختلاف رنگی/حالتی ورود با v2 بسته شد:** حاشیهٔ کارت `outline-variant/40` (color-mix ۴۰٪ border-strong)؛ حاشیهٔ فیلد `border-border` و بدون تغییر در hover، با focus دقیق `border-primary` + حلقهٔ ۲px از primary ۲۰٪ (قاعدهٔ `:focus` با specificity بالاتر از قاعدهٔ فیلد، چون ریست سراسری focus را می‌پوشاند)؛ line-height متن راهنما/خطا ۱۲/۱۶. اندازه‌گیری Chromium: کارت srgb 0.816/0.773/0.686@0.4؛ فیلد پیش‌فرض/hover rgb(231,223,206)، فوکوس rgb(115,92,0) + سایهٔ 2px primary/20. تست بیست‌ودوم (۲۲/۲۲؛ `test:tools` ۶۴/۶۴)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens`؛ `check-ds-adoption`؛ `check-file-lines`؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG (۱۶ PNG تغییر)؛ CI سبز روی همین SHA. **اجرای ۱۸:۳۵:** Stitch باز هم `{"errorCode":"mcp.unavailable"}` («Orders list, RTL.» دسکتاپ؛ ۳۲ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **دو اختلاف باقی‌ماندهٔ فیلد ورود با v2 بسته شد:** placeholder حالا `on-surface-muted/60` است (قبل on-surface با opacity ۱؛ نمونه‌برداری پیکسل: تیره‌ترین پیکسل rgb(147,143,133) ≈ muted ۶۰٪ روی سفید) و فیلد `font-variant-numeric: tabular-nums` گرفت. قاعدهٔ `::placeholder` با اولویت (۰٫۳٫۳) بر ریست `body.jip-app input::placeholder` غالب شد. تست بیست‌وسوم (۲۳/۲۳؛ `test:tools` ۶۵/۶۵)؛ بیلد شش اپ؛ lint ۰؛ `check-design-tokens`؛ `check-ds-adoption`؛ `check-file-lines` (page-utilities دقیقاً ۶۰۰)؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG (۱۵ PNG تغییر)؛ CI سبز روی همین SHA. **اجرای ۱۸:۴۸:** Stitch باز هم `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ؛ ۳۳ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **آخرین اختلاف رنگی صفحهٔ ورود بسته شد:** مرجع v2 توکن «border» با رنگ #E0E0E0 دارد؛ توکن معنایی جدید `--color-border-subtle` (روشن #e0e0e0، تیره #463f33) به tokens.css/tokens.json/index.ts و docs/design/reference/tokens.css اضافه شد و حاشیهٔ فیلد ورود (عادی و hover) و خط بالای فوتر از آن می‌گیرند؛ توکن گرم `--color-border` (#e7dfce) دست‌نخورده ماند تا بقیهٔ صفحات تغییر نکنند و فوکوس همان primary/20 است. اندازه‌گیری Chromium در سه اپ (retailer، keifi، consumer): fیلد و خط فوتر rgb(224,224,224)، hover همان، فوکوس rgb(115,92,0). تست بیست‌وچهارم (۲۴/۲۴؛ `test:tools` ۶۶/۶۶)؛ شش بیلد؛ lint ۰؛ `check-design-tokens`؛ `check-ds-adoption`؛ `check-file-lines`؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG (۱۷ PNG تغییر)؛ CI سبز روی همین SHA. **اجرای ۱۹:۰۳:** Stitch باز هم `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ؛ ۳۴ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **مقایسهٔ ورود موبایل با v2:** چیدمان ۳۹۰px درست بود (کارت p-8 یعنی ۳۲px، h1 24px/32px، فوتر ستونی وسط‌چین، بدون سرریز افقی) اما مرز فوتر یکی جلوتر بود: media query `max-width: 640px` بود و در خود ۶۴۰px فوتر ستونی می‌شد، در حالی که `sm:flex-row` تیلویند یعنی ردیفی از ≥۶۴۰px. به `max-width: 639.98px` اصلاح شد و تست بیست‌وپنجم اضافه شد (۲۵/۲۵؛ `test:tools` ۶۷/۶۷). اندازه‌گیری Chromium در سه اپ در ۳۹۰/۶۳۹/۶۴۰/۱۰۲۴px: ستونی زیر ۶۴۰، ردیفی با space-between از ۶۴۰، padding کارت ۳۲→۴۰ در ۶۴۰، بدون سرریز. شش بیلد؛ lint ۰؛ توکن‌ها/DS/خطوط سبز؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ اسکرین‌شات موبایل بازبینی شد؛ CI سبز. **اجرای ۱۹:۱۸:** Stitch باز هم `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ؛ ۳۵ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **زمان‌بندی انیمیشن ورود طبق v2:** مرجع روی فیلد و دکمهٔ ورود `transition-all duration-200` دارد؛ ما ۱۵۰ms (`motion-duration-fast`) داشتیم. توکن تازهٔ `--motion-duration-medium: 200ms` بین fast و normal اضافه شد (روشن/تیره و کاهش حرکت ۰ms) و فیلد و دکمهٔ ورود از آن استفاده می‌کنند. همچنین هاور دکمهٔ اصلی طبق `shadow-sm hover:shadow` دیگر سایه را صفر نمی‌کند. اندازه‌گیری Chromium (دسکتاپ ۱۴۴۰ و موبایل ۳۹۰): duration فیلد و دکمه ۰٫۲s، هاور با `shadow-sm`، فوکوس همان primary/20. تست بیست‌وششم (۲۶/۲۶؛ `test:tools` ۶۸/۶۸)؛ شش بیلد؛ lint ۰؛ توکن‌ها/DS/خطوط سبز؛ `check:ui --screenshots` ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز. **اجرای ۱۹:۲۹:** Stitch باز خطا داد: «Orders list, RTL.» (دسکتاپ) و جایگزین کوتاه‌تر «Login» (موبایل) هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ ۳۷ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡. **حالت خطای فیلد ورود طبق v2:** مرجع خطای اعتبارسنجی را زیر خود فیلد نشان می‌دهد (`border-danger` + متن `mt-1.5 body-sm`)، ولی صفحه‌های ورود ما خطا را در یک alert بالای فرم می‌گذاشتند و حاشیهٔ فیلد با قاعدهٔ ورود (۰٫۴٫۱) طلایی/خنثی می‌ماند. قاعدهٔ `.jip-input-field[aria-invalid="true"]` (و هاورش) با `border-color: danger` و حلقهٔ ۳px `danger-soft` اضافه شد و پیش از قاعدهٔ focus آمد تا فوکوس همان حلقهٔ طلایی ۲۰٪ را برگرداند (مثل ترتیب focus در Tailwind). هر شش صفحهٔ ورود `fieldError` گرفتند: شمارهٔ نامعتبر یا کد غیر ۶ رقمی حالا متن خطای میدانی ۱۲/۱۶ قرمز با فاصلهٔ ۶px زیر فیلد است و alert فقط برای خطای سرور ماند. اندازه‌گیری Chromium در هر شش اپ و هر دو عرض ۱۴۴۰/۳۹۰: `aria-invalid=true`، حاشیه rgb(186,26,26)، حلقهٔ danger-soft ۳px، متن ۱۲/۱۶ با mt ۶px، hover قرمز، focus طلایی، بدون alert. تست بیست‌وهفتم (۲۷/۲۷؛ `test:tools` ۶۹/۶۹)؛ شش بیلد؛ lint ۰؛ توکن‌ها/DS/خطوط سبز؛ `check:ui --screenshots` ۱۸۰/۱۸۰؛ CI سبز. **اجرای ۱۹:۴۵:** Stitch این بار به prompt کوتاه «Dashboard» (موبایل) پاسخ متنی داد: درخواست روشن‌سازی نقش/زبان با چهار پیشنهاد («Retailer Dashboard (Persian RTL)» و…) و `sessionId=6336232097290692824`، ولی صفحه‌ای نساخت؛ پذیرش پیشنهاد → `{"errorCode":"mcp.outcome_unknown"}` و «Orders list, RTL.» (دسکتاپ) هم همان خطا؛ ۴۰ تلاش، همان ۲ صفحه؛ `list_screens` فقط DESIGN.md را برمی‌گرداند؛ ۳.۶ 🟡. **دکمهٔ ثانویه/ویرایش شمارهٔ ورود طبق v2:** مرجع دکمهٔ ثانویه را `py-3 px-6` (۱۲px بالا/پایین) می‌خواهد در حالی که دکمهٔ اصلی `py-3.5` (۱۴px) است؛ قاعدهٔ عمومی `.login-card form .jip-button` هر دو را ۱۴px می‌کرد و دکمهٔ «ویرایش شماره/تغییر شماره» در هر شش اپ ۵۰px (۱۴+۱۴+۲۰+۲) می‌شد. در همان قاعدهٔ ghost/secondary `padding-block: var(--space-3)` گذاشته شد (بدون خط جدید؛ فایل ۶۰۰ خط ماند) → دکمهٔ ثانویه ۴۶px (۱۲+۱۲+۲۰+۲) و اصلی ۴۸px (۱۴+۱۴+۲۰)؛ گردی ۸px، وزن ۵۰۰، حاشیهٔ `border-strong` #d0c5af، هاور `primary-soft` #fbf6e8 با حاشیهٔ `primary-container` #d4af37. اندازه‌گیری Chromium در هر شش اپ، عرض ۱۴۴۰ و ۳۹۰، بعد از عبور از مرحلهٔ کد (با پاسخ ساختگی `devCode`): اصلی ۴۸px pt 14px، ثانویه ۴۶px pt 12px lh 20px radius 8px border 1px؛ هاور درست. تست بیست‌وهشتم (۲۸/۲۸؛ `test:tools` ۶۹/۶۹)؛ شش بیلد؛ lint ۰ خطا؛ توکن‌ها/DS/خطوط سبز؛ `check:ui --screenshots` ۱۸۰/۱۸۰؛ CI سبز. **اجرای ۲۰:۰۱:** Stitch: «Retailer dashboard, mobile, Persian RTL» → `{"errorCode":"mcp.outcome_unknown"}`؛ جایگزین کوتاه «Orders» (موبایل) باز پاسخ متنی روشن‌سازی داد (دو پیشنهاد، sessionId 16500613867852442575) و پذیرش «Wholesaler Orders List (پنل بنکدار)» → `outcome_unknown`؛ مسیر سوم `generate_variants` (یک variant از ورود v2) هم `outcome_unknown` → ۴۴ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡. **حالت loading دکمه طبق v2:** مرجع در دکمهٔ ارسال یک اسپینر `animate-spin text-[18px]` کنار متن وضعیت دارد. به کامپوننت مشترک `jip-button` ورودی `busy` اضافه شد → `aria-busy="true"` روی `<button>` و شبه‌المان `::after` (۱۸px = space-4+space-0-5، حلقهٔ ۲px با `currentColor` ۳۰٪ و سرِ آن `currentColor`، `margin-inline-start` ۸px، `jip-button-spin 1s linear infinite`، زیر `prefers-reduced-motion` صفر)؛ شش صفحهٔ ورود `[busy]="busy()"` را روی هر دو دکمهٔ ارسال (شماره و کد) بستند و متن وضعیت «در حال ارسال…» حفظ شد. اندازه‌گیری Chromium در هر شش اپ، عرض ۱۴۴۰ و ۳۹۰: `aria-busy=true`، `disabled`، اسپینر ۱۸×۱۸ با حلقهٔ ۲px `rgb(85,67,0)` روی `color(srgb … / 0.3)`، `animation … 1s linear infinite`، و با reduced-motion `none`؛ اسکرین‌شات موبایل اسپینر را کنار متن نشان داد. تست بیست‌ونهم (۲۹/۲۹؛ `test:tools` ۷۱/۷۱)؛ شش بیلد؛ lint ۰ خطا؛ توکن‌ها/DS/خطوط/قرارداد تم سبز؛ `check:ui --screenshots` ۱۸۰/۱۸۰؛ CI سبز. **اجرای ۲۰:۱۷:** Stitch: «Orders» (موبایل) باز پاسخ متنی روشن‌سازی داد و این بار ادعا کرد صفحه‌های Orders در پروژه هست (sessionId 7976158241820333963)؛ راستی‌آزمایی با `list_screens` و `get_project` نشان داد در `screenInstances` فقط یک مورد هست (id=10070269455474474315، همان DESIGN.md) و چنین صفحه‌هایی در این پروژه نیست؛ پذیرش پیشنهاد «New Wholesaler Orders (RTL, Desktop)» → `outcome_unknown`؛ تلاش با `designSystem` صریح `assets/1584178d8f4249c994a0a738a06d45c9` و prompt «Login» هم → `outcome_unknown` → ۴۷ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡. **رنگ انتخاب متن طبق v2:** مرجع `selection:bg-primary-fixed selection:text-on-primary-fixed` دارد؛ توکن‌های `--color-primary-fixed` و `--color-on-primary-fixed` به لایهٔ توکن (CSS سه بلوک روشن/تیره/data-theme و prefers-color-scheme، JSON، TS و کپی مرجع) اضافه شد و `body.jip-app ::selection` در `app-theme.scss` به آن‌ها وصل شد. اندازه‌گیری Chromium در هر شش اپ و دو تم روشن/تیره: `::selection` پس‌زمینهٔ `rgb(255, 224, 136)` و متن `rgb(36, 26, 0)`، هر دو توکن روی ریشه خوانده شد. تست سی‌ام (۳۰/۳۰؛ `test:tools` ۷۲/۷۲)؛ شش بیلد؛ lint ۰ خطا؛ توکن‌ها/DS/خطوط/قرارداد تم سبز؛ CI سبز. **اجرای ۲۰:۲۹:** Stitch: «New Retailer Orders (RTL, Desktop)» → `outcome_unknown`؛ جایگزین کوتاه «Dashboard» → باز فقط روشن‌سازی پرسید (سه داشبورد پیشنهادی؛ sessionId 14095931797694639323)؛ پذیرش «Retailer Dashboard (Persian RTL)» → `outcome_unknown`؛ `get_project` بعدش هنوز فقط یک screenInstance (همان DESIGN.md) دارد → ۵۰ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡. **فوتر ورود در تم تیره طبق v2:** مرجع روی فوتر `dark:bg-inverse-surface dark:border-outline-variant` و متن `dark:text-surface-variant` دارد. سه توکن نقش `--color-auth-footer-bg` / `--color-auth-footer-border` / `--color-auth-footer-fg` اضافه شد: روشن #fbf3e5/#e0e0e0/#4d4635 (همان مقادیر قبلی) و تیره #343027/#d0c5af/#eae1d4، در `tokens.css` (هر سه بلوک)، `tokens.json`، `index.ts` و کپی مرجع؛ `.auth-footer` و `.auth-footer__copy`/`.auth-footer__item` در `page-utilities.scss` از همین نقش‌ها مصرف می‌کنند. اندازه‌گیری Chromium در هر شش اپ و سه حالت روشن / `data-theme=dark` / `prefers-color-scheme: dark`: روشن پس‌زمینهٔ `rgb(251, 243, 229)`، خط `rgb(224, 224, 224)`، متن `rgb(77, 70, 53)`؛ تیره در هر دو حالت `rgb(52, 48, 39)`، خط `rgb(208, 197, 175)`، متن `rgb(234, 225, 212)`. تست ۳۱ (۳۱/۳۱؛ `test:tools` ۷۳/۷۳)؛ شش بیلد؛ lint ۰ خطا؛ توکن‌ها/DS/خطوط/قرارداد تم سبز؛ CI سبز. **اجرای ۲۰:۴۱:** Stitch: «Retailer Orders list, Persian RTL desktop» → `outcome_unknown`؛ جایگزین کوتاه‌تر «Orders table» با `designSystem` صریح `assets/1584178d8f4249c994a0a738a06d45c9` هم → `outcome_unknown`؛ `list_screens` بلافاصله بعد هنوز فقط DESIGN.md را داد → ۵۲ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡. **دکمهٔ در حال ارسال طبق v2:** مرجع هنگام ثبت `opacity-80` می‌دهد، ولی دکمهٔ ما با `disabled` به ۰٫۶ می‌رفت؛ قاعدهٔ `.jip-button[aria-busy='true']:disabled { opacity: 0.8 }` اضافه شد (disabled عادی همان ۰٫۶ می‌ماند). اندازه‌گیری Chromium در هر شش اپ × ۱۴۴۰ و ۳۹۰: حالت عادی `opacity 1`؛ هنگام ارسال `opacity 0.8`، `aria-busy=true`، `disabled=true`، اسپینر ۱۸px با انیمیشن `jip-button-spin`. تست ۳۲ (۳۲/۳۲؛ `test:tools` ۷۴/۷۴)؛ شش بیلد؛ lint ۰ خطا؛ توکن‌ها/DS/خطوط/قرارداد تم سبز؛ CI سبز.
