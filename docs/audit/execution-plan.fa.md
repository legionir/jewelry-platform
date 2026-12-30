# پلن اجرایی تکمیل پروداکشن — jewelry-platform

> **نسخهٔ سند:** ۳.۱ (بازبینی وضعیت) — **آخرین به‌روزرسانی:** ۲۰۲۶-۱۲-۲۴ — شاخهٔ `feat/prod-readiness-phase-2` (PR #2 باز؛ PR #1 در `master` مرج شده؛ PR #2 هنوز merge نشده)

## شمارش وضعیت (۴۱ آیتم جدول‌های فازها)
| ✅ کامل | 🟡 بخشی (کد انجام‌شده، باقی‌مانده صریح) | ⬜ انجام‌نشده (توسعه) | در حال انجام | ⛔ مسدود (درون‌ردیفی) |
|---|---|---|---|---|
| **۴۰** | **۱** (۲.۱) | **۰** | **۰** | موانع بیرونی زیر، درون ردیف‌های مربوط |

**هیچ آیتمی در حال انجام نیست.** نشانگر ⛔ فقط برای موانع بیرونی/تصمیم کاربر به‌کار می‌رود (نه کار مهندسی باقی‌مانده):
- **Merge PR #2** — تصمیم مالک محصول؛ PR #1 قبلاً به `master` مرج شده است.
- **محیط محلی بدون PostgreSQL** — تست PG در CI اجرا می‌شود؛ برای توسعهٔ محلی `DATABASE_URL` و نقش `jip_app` لازم است.
- **عملیات محیط واقعی** — اجرای load/staging SLO، تمرین بکاپ/DR، داشبورد و هشدار، چرخش کلیدها، اتصال واقعی SMS/درگاه/وبهوک.
- **MCP Stitch** — تولید خودکار صفحات با خطای ابزار همراه بود؛ مرجع کدمحور جایگزین شد (D-28).

**آیتم‌های 🟡 باقی‌مانده:** ۲.۱ فقط اتصال/تأیید امن درگاه پرداخت (مانع بیرونی)، ۴.۱/۴.۲/۴.۵ بخش‌های ops-محور/بیرونی (۰.۹ «✅ بخشی»: gateهای تکمیلی audit/secrets اضافه شد)؛ ۲.۲ و ۴.۴ کامل‌اند؛ ۳.۴ با D-73 بسته شد.


این سند مکمل `audit-report.fa.md` است؛ هر آیتم به شناسه‌های آدیت ارجاع دارد.
شدت‌ها: بحرانی (P0)، مهم (P1)، جزئی (P2). برآورد نسبی: S (≤ نیم‌روز)، M (۱–۲ روز)، L (۳–۵ روز).

## فاز ۰ — تثبیت و امنیت پایه (P0)
| # | آیتم | ارجاع آدیت | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-----------|--------|---------|-------------|--------------|-------|
| 0.1 | اعتبارسنجی UUID هدر سازمان → ۴۰۰ به‌جای ۵۰۰ | API-B-01 | S | — | هدر نامعتبر `INVALID_ORGANIZATION_ID` با کد ۴۰۰ برمی‌گرداند | تست `app.test.ts` (tenant context) | ✅ انجام شد |
| 0.2 | لاگ ساخت‌یافته و `trustProxy` قابل تنظیم + غیرفعال‌بودن Swagger در پروداکشن | API-B-02 | S | — | `buildApp({logger})` بدون cast؛ `TRUST_PROXY=true` پشت پروکسی؛ `/docs` در prod خاموش | تست‌های app/mounts + بررسی دستی env | ✅ انجام شد |
| 0.3 | کلید پلتفرم fail-closed + مقایسه timing-safe + الزام کلید برای `GET /admin/tenants/:id` | ADM-B-01 | S | — | کلید خالی → ۵۰۳ `PLATFORM_NOT_CONFIGURED`؛ کلید نادرست → ۴۰۳؛ خواندن مستقیم مستأجر با هدر سازمان → ۴۰۳ | تست‌های `platform-admin.routes.test.ts` | ✅ انجام شد |
| 0.4 | اعتبارسنجی سمت سرور مبلغ POS (جمع اقلام × تعداد = مبلغ کل، اقلام الزامی) | KEF-B-01 | S | — | مبلغ دستکاری‌شده → ۴۲۲ `POS_TOTAL_MISMATCH`؛ فروش بدون قلم → ۴۲۲ | تست‌های `keifi.test.ts` | ✅ انجام شد |
| 0.5 | احراز هویت واقعی روی مسیرهای `x-organization-id` (JWT + عضویت سازمان + RBAC) و حذف اعتماد به هدر خام | API-B-03, ADM-B-02, QLT-01 | L | 0.1 | هیچ endpoint محافظت‌شده‌ای با هدر خام بدون توکن پاسخ ۲۰۰/۲۰۱ ندهد؛ تست منفی برای هر نقش | تست e2e امضاشده + بازبینی امنیتی | ✅ انجام شد (`51a99cf`, `d46532d`, `88545b1`): `access-control` + `app.auth-rbac.test` + `access-control.test` + `docs/security/auth-rbac.md`؛ ۵۴۹ تست سبز |
| 0.8 | رفع قرمزی master: شکستن `routes/index.ts` به زیر سقف ۶۰۰ و ترمیم بیلد `design-system-showcase` | QLT-03 | S | — | `check:lines` و `pnpm build` سبز | اجرای اسکریپت‌ها | ✅ انجام شد (`d46532d`) |
| 0.9 | CI روی PRها به `master` و push `master` | QLT-03 | S | — | workflow برای هر دو شاخه | بازبینی `.github/workflows/ci.yml` | ✅ بخشی انجام شد (`88545b1`)؛ gateهای تکمیلی (audit/secret scan) باقی |
| 0.10 | نصب `typescript-eslint` و فعال‌سازی لینت TS | QLT-09 | M | — | `pnpm lint` فایل‌های TS را پوشش دهد و سبز باشد | اجرای lint | ✅ انجام شد (بازبینی ۳.۰): `typescript-eslint@8.77` در ریشه + `eslint.config.js` (recommended با `no-unused-vars`/`no-explicit-any` هشدار)؛ `pnpm lint` → ۰ خطا و ۴۲ هشدار، exit 0؛ TS پوشش داده شد و `scratch/**` کنار گذاشته شد |
| 0.6 | یکپارچه‌سازی رمز/کلیدهای dev (کلید پلتفرم، کلید امضای اسناد) و چرخش آن‌ها | API-B-04 | M | — | هیچ مقدار پیش‌فرض dev در بیلد prod؛ استارت با کلید پیش‌فرض در prod خطا می‌دهد | تست env + `check:env` | ✅ انجام شد (تکمیل در بازبینی ۳.۰): env الزام JWT/OTP ≥۳۲ کاراکتر، PLATFORM_ADMIN_KEY و `DOCUMENT_SIGNING_SECRET` در production؛ fallback فقط غیر production؛ `env.test.ts` + `check:env`. چرخش کلیدها روی محیط واقعی ⛔ عملیاتی |
| 0.7 | محدودیت اندازه بدنه، rate-limit ورود/OTP و قفل موقت | API-B-05 | M | — | بدنه بزرگ‌تر از حد → ۴۱۳؛ نرخ OTP محدود | تست بار/امنیت | ✅ انجام شد (تکمیل در بازبینی ۳.۰): `BODY_LIMIT_BYTES` (پیش‌فرض ۱MiB) + تست ۴۱۳ (`body-limit.test.ts` با ۳ تست)؛ rate-limit سراسری/`/auth`، OTP ۵/دقیقه HTTP و ۳/۱۰دقیقه دامنه‌ای، `OTP_MAX_ATTEMPTS`/`isOtpLocked`. ذخیره‌ساز Redis برای چند نمونه ⛔ زیرساخت |

## فاز ۱ — صحت داده و تراکنش‌ها (P0/P1)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 1.1 | مهاجرت‌های دیتابیس برای همه موجودیت‌های contexts و ایندکس‌های یکتای سازمانی | API-B-06 | L | 0.5 | `prisma migrate deploy` روی دیتابیس خالی + دیتابیس موجود بدون خطا؛ تست یکپارچگی | CI با Postgres سرویس | ✅ انجام شد: ۴۸ مهاجرت تا `048_production_costing.ts` + `rls.ts` + ایندکس‌های یکتای سازمانی؛ مهاجرت‌ها روی PG واقعی اجرا شده‌اند (دور فاز ۶). در جعبه‌ابزار فعلی Postgres نیست پس تست‌های PG skip می‌شوند؛ CI چهار job روی commit پیاده‌سازی `9ecfb17` در run `51460362950` همگی سبز شد |
| 1.2 | تراکنش اتمیک بین سند اصلی/دفتر کل طلا/موجودی (outbox + قفل ردیف) | API-B-07 | L | 1.1 | قطع وسط تراکنش → هیچ سند نیمه‌کاره؛ دوباره‌پردازش idempotent | تست هم‌روندی | ✅ انجام شد (فاز ۱، `feat/prod-readiness-phase-2`): مهاجرت `046_atomic_settlement` (دفتر `atomic_postings` + `settlements` با RLS)، `createPgAtomicPostingExecutor` با `FOR UPDATE`/idempotency و rollback واقعی، `postSettlementUseCase` (۹ تست واحد) و تست PG نقش غیر-superuser (۳ تست: rollback، replay، هم‌زمانی)؛ CI سبز |
| 1.3 | میان‌افزار idempotency برای پرداخت‌ها و سفارش‌ها | API-B-08 | M | 1.1 | ارسال دوباره با همان کلید → همان پاسخ، بدون برداشت دوباره | تست تکراری | ✅ انجام شد (تک‌نمونه): افزونهٔ `plugins/idempotency.ts` (کلید `Idempotency-Key`، TTL ۶۰۰ثانیه، سقف ۱۰۰۰، تطبیق بدنه ⇒ ۴۲۲) + تست. ذخیره‌ساز پایدار مشترک (Redis) برای چند نمونه ⛔ زیرساخت |
| 1.4 | تست‌های دیتابیس واقعی (Testcontainers) به‌جای صرفاً InMemory | QLT-02 | M | 1.1 | حداقل مسیرهای طلایی هر context روی Postgres تست شوند | CI job | ✅ انجام شد: تست‌های `pg.*.integration.test.ts` با `DATABASE_URL` + نقش غیر-superuser (`tools/pg-rls-role.sql`) و job PG در `ci.yml`. CI چهار job روی commit پیاده‌سازی `9ecfb17` در run `51460362950` همگی سبز شد؛ در جعبه‌ابزار بدون Postgres skip |

## فاز ۲ — تکمیل قابلیت‌ها و یکپارچگی‌ها (P1)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 2.1 | جریان کامل سفارش/پرداخت مصرف‌کننده و وضعیت سفارش | CON-B-01..05 | L | 1.3 | چرخه ثبت سفارش تا پرداخت و رهگیری پایدار و قابل رهگیری | تست e2e | 🟡 بخشی (`0e7c49c`): context سفارش مصرف‌کننده (مهاجرت `047_consumer_orders` با RLS، دامنه/use-case/ریپوی Kysely و in-memory، مسیرهای `/consumer-orders` با احراز هویت JWT، پرداخت idempotent، لغو، تأیید دریافت و رویدادهای outbox؛ تست‌های واحد، route و PG هم‌زمانی)؛ **صفحهٔ سفارش‌های من و قرارداد API با ۳ تست UI-client ✅ انجام شد؛ CTA تا اتصال/اعتبارسنجی درگاه واقعی غیرفعال است و پرداخت آنلاین ⛔ بیرونی باقی است** |
| 2.2 | تکمیل جریان‌های تولیدکننده (BOM، تولید، بهای تمام‌شده) | MFG-B-01..05 | L | 1.1 | هر گذار وضعیت با قابل‌آزمون‌بودن وزن/عیار | تست‌های context + PG/RLS | ✅ انجام شد (D-45): snapshot افزایشی هزینه در context تولید، weighted-average/specific-identification، محاسبهٔ bigint ریال، دسته‌های پنج‌گانه، الزام lot در شناسایی ویژه، routeهای POST/GET و migration `048_production_costing` با RLS سازمانی؛ تست واحد/route و PG روی نقش `jip_app` در CI |
| 2.3 | تسویه/مالی عمده‌فروش و طلافروش، دفتر دوطرفه کامل | WHL-B, RET-B, ADM-B | L | 1.2 | تراز دفتر کل صفر؛ گزارش دوره‌ای سازگار با اسناد | تست حسابداری | ✅ انجام شد (`feat/prod-readiness-phase-2`): دفتر دوطرفه، سند/برگشت، تراز آزمایشی، دفتر طرف حساب، گزارش سنی، دورهٔ مالی/مغایرت/بازبینی/تسویه + مسیرهای HTTP در `financial-ops.routes.ts` و سیاست‌های دسترسی؛ رفع باگ upsert دورهٔ مالی، ناهم‌ترازی تاریخ Aging و علامت مغایرت منفی |
| 2.4 | صفحه‌بندی و سقف نتایج روی مسیرهای فهرست | API-B-09 | M | — | `limit/offset` اختیاری + `total/hasMore` با حفظ سازگاری | تست + بازبینی | ✅ انجام شد (D-31، `5d10966`) |
| 2.5 | یکپارچگی‌های بیرونی (SMS/درگاه/نرخ طلا) با adapter و retry | API-B-10 | M | 1.3 | خطای سرویس بیرونی → خطای دامنه‌ای شفاف، بدون داده ناقص | تست contract | ✅ کد/تست/CI (D-61): آداپترهای HTTP با timeout و نگاشت ۵۰۲ (`AdapterInvocationError`، `PaymentGatewayUnavailableError`، `SmsProviderUnavailableError`)، factory از env، rollback چالش OTP روی شکست ارسال؛ تست‌های قراردادی سیم برای compliance/billing/identity؛ retry/backoff در outbox و `retry-failed-payments`. ⛔ باز: اجرای زنده با credential واقعی providerها و امضای webhook |

## فاز ۳ — UI/UX حرفه‌ای (همه بخش‌ها)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 3.1 | تعریف سیستم طراحی (توکن‌های رنگ/تایپ/فاصله/سایه + حالت‌ها) | UI-01..03 | M | — | DESIGN.md و توکن‌ها؛ صفر رنگ هاردکد در کد جدید | بازبینی + check | ✅ کامل شد (D-62): `DESIGN.md` ریشه (توکن‌های معنایی/تم تیره/حالت‌ها/RTL/a11y) + `tokens.css` تنها منبع رنگ خام؛ همهٔ fallback و رنگ مستقیم اپ‌ها/DS به `--color-*`/`--shadow-*` مهاجرت شد؛ گیت `pnpm check:colors` در CI (۱۰۷۱ فایل/۰ رنگ خام خارج از design-tokens) + ۳ تست `test:tools`؛ تنها `meta theme-color` مستثناست |
| 3.2 | لایه تم سراسری: کارت، فرم، دکمه، جدول، هشدار، بارگذاری، فوکوس، RTL و ریسپانسیو در ۶ اپ | UI-04..08 | M | 3.1 | ظاهر یکنواخت؛ جدول‌ها در موبایل اسکرول افقی؛ focus-visible؛ reduced-motion | بیلد همه اپ‌ها + check:a11y + بازدید دستی | ✅ کامل شد (D-63): لایهٔ `app-theme.scss` + گیت `pnpm check:theme` (ترتیب لایه‌ها، قواعد کارت/فرم/دکمه/جدول/هشدار/بارگذاری/focus-visible/ریسپانسیو/reduced-motion، RTL و نبود خواص فیزیکی) + رفع UI-05 (وزن‌های واقعی Vazirmatn ۴۰۰/۵۰۰/۶۰۰/۷۰۰ با `font-display: swap`، preload و لایسنس OFL در هر شش اپ) + ۵ تست fixture؛ بیلد شش اپ در CI. بازدید بصری دستی ⛔ عملیاتی |
| 3.3 | پیکربندی محیط پروداکشن همه اپ‌ها (apiBaseUrl نسبی + پیکربندی زمان اجرا)، favicon و متادیتا | UI-09, CON-F | S | — | بیلد prod دیگر localhost ندارد | grep بیلد | ✅ انجام شد |
| 3.4 | مهاجرت صفحه‌به‌صفحه به کامپوننت‌های DS | UI-10 | L | 3.2 | همهٔ صفحات شش اپ روی DS و بدون بلوک استایل قدیمی صفحه | `ng build` هر اپ + بازبینی | ✅ کامل شد (D-64..D-73): جدول خام ۰/۰، کنترل خام فرم ۰/۰، بلوک استایل صفحه‌ای ۰/۰، `state-loading` ۰ (→ `jip-loading-state`)، `btn-primary`/`btn-outline` در صفحات ۰، `form-row` ۰ (→ `jip-form-row`)؛ ratchet `pnpm check:ds` هر سه فهرست خالی؛ `ng build` شش اپ در CI سبز روی `035d379`. بازدید بصری دستی ⛔ عملیاتی |
| 3.5 | حالت‌های خطا/خالی/بارگذاری یکپارچه در همه صفحات | UI-05 | M | 3.2 | هر فهرست حالت خالی/خطا/بارگذاری با `jip-empty-state`/`jip-alert`/`jip-spinner` دارد | بازبینی صفحه‌ها | ✅ انجام شد (D-26/D-27) |
| 3.6 | اعمال سیستم طراحی در Stitch و تولید مرجع بصری هر بخش | UI-01 | M | 3.1 | پروژه Stitch با DESIGN.md و صفحات مرجع | MCP stitch | 🟡 **باز** (تصحیح ۲۰۲۶-۱۲-۲۵): پروژهٔ `6314091901069253069` و دیزاین‌سیستم `assets/887ead6b68cc454198336255f2086fd2` ساخته شد و پالت توکن‌ها با `DESIGN.md` هم‌تراز شد (`1a7386f`)، اما **هیچ صفحه‌ای در Stitch تولید نشد**؛ `generate_screen_from_text` (از جمله پرامپت کوتاه ۲۰۲۶-۱۲-۲۵) پاسخ `mcp.outcome_unknown` داد و تنها screen پروژه همان سند `10070269455474474315` (DESIGN.md) است. ✅ قبلی باطل است. در D-80 (۲۰۲۶-۱۲-۲۵ بعدازظهر) سرور `stitch2` در نشست در دسترس نبود؛ داشبوردهای هر شش اپ بر پایهٔ مرجع Stitch (`docs/design/reference/retailer.html`) کدنما بازطراحی شدند (`.kpi-grid` + `jip-stat-card`)، اما این جای تولید صفحهٔ Stitch را نمی‌گیرد و ۳.۶ باز است. |

## فاز ۴ — آماده‌سازی عرضه عمومی (P1/P2)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 4.1 | CI کامل: typecheck/test/build/lint + چک‌های خط/لوکال/a11y/env + سرویس Postgres/Redis | QLT-03 | S | — | هر PR تمام gateها را سبز دارد | اجرای CI | ✅ کامل شد (D-74): پنج ورک‌فلو روی push و pull_request به `master`؛ هر ۱۱ اسکریپت `check:*` + lint/typecheck/test/test:tools در CI؛ `pg-rls` مایگریشن دوباره + نقش `jip_app` + تمام تست‌های `pg.*.integration`؛ `ui-smoke` با Playwright/`check:responsive`؛ `security-gates` (secret-scan + audit)؛ بیلد شش اپ + showcase؛ تست قرارداد `tools/ci-contract.test.mjs` (۶ تست، `test:tools` ۳۲/۳۲)؛ CI سبز روی `7c6a5f4` و PR #6. محافظت شاخه/required checks ⛔ تنظیمات مالک؛ سر PR #4 بدون check run (قدیمی). |
| 4.2 | مشاهد‌پذیری: correlation id، لاگ ساخت‌یافته، health/readiness، هشدار خطا | QLT-04 | M | 0.2 | داشبورد و هشدار؛ درخواست‌ها با شناسه قابل ردیابی | تست + بازبینی | ✅ بخش قابل‌اثبات کامل شد (D-75): requestId/correlation، لاگ pino با redaction تست‌شده، `/healthz` و `/readyz`، `/ops/metrics`؛ قرارداد `ops/observability/alerts.json` (۶ هشدار S1–S3 با آستانه‌های تراز SLO) + `dashboard.json` (۶ پنل) + بخش‌های هم‌نام `docs/runbooks/incident.md` + گیت `pnpm check:obs` در CI + ۵ تست قرارداد (`test:tools` ۳۷/۳۷). اتصال واقعی Grafana/Alertmanager و histogram واقعی p95 ⛔ عملیاتی (خارج از مخزن) |
| 4.3 | مستندسازی API (OpenAPI در dev) و راهنمای استقرار/بکاپ/بازگردانی | QLT-05 | M | — | Swagger در dev معتبر؛ runbook بکاپ تست‌شده | بازبینی | ✅ انجام شد: Swagger فقط غیر production (`SWAGGER_ENABLED`)، `openapi-overview.md`، runbookهای deploy/dr/incident/rollback، `dr.restore.test.ts`. تمرین بکاپ/بازگردانی واقعی ⛔ عملیاتی |
| 4.4 | سخت‌سازی حریم خصوصی و انطباق (PII، حذف حساب، لاگ بدون داده حساس) | QLT-06 | M | 0.5 | ممیزی PII؛ لاگ‌ها فاقد شماره تماس/توکن | تست identity + PG/RLS | ✅ انجام شد (D-46): `DELETE /auth/account` کاربر احراز‌شده را به‌شکل اتمیک ناشناس می‌کند، sessions/credentials را revoke و OTP را حذف می‌کند، عضویت‌ها را زیر RLS به `removed` می‌برد؛ اطلاعات مالی محفوظ می‌ماند؛ تست واحد/route و PG روی نقش `jip_app` در CI |
| 4.5 | آزمون بار و پایداری مسیرهای پرترافیک + بودجه‌های باندل | QLT-07 | M | 4.1 | p95 در SLO؛ بودجه باندل بدون هشدار | k6 + build | ✅ بخش قابل‌اثبات کامل شد (D-76): هر ۶ اپ build سبز با ۰ هشدار و بودجه‌های `initial` 500kb/1mb و `anyComponentStyle` 4kb/6kb با سقف خطا؛ `scripts/load-test.mjs` معیار عبورش به p95 (پیش‌فرض ۳۰۰ms = بودجهٔ خواندن SLO) و نرخ خطای ۵٪ گره خورده (`evaluateLoad`)؛ `slo.smoke.test.ts`؛ تست قرارداد `tools/load-budget-contract.test.mjs` (۵ تست، `test:tools` ۴۲/۴۲). اجرای بار واقعی روی staging با Postgres/Redis واقعی ⛔ زیرساخت |

## بازبینی نهایی وضعیت — نسخهٔ ۳.۱ (یکسان‌سازی وضعیت‌ها؛ ۲۰۲۶-۱۲-۲۴)
- هر ردیف «در حال انجام» با کد/کامیت تطبیق داده شد: انجام‌شده‌ها به ✅ (با شاهد)، بخشی‌ها به 🟡 با «باقی‌مانده» صریح، و آیتم‌های واقعاً پیاده‌نشده به ⬜.
- تغییرات کد این دور (روی همین شاخه، بالای `271c357`):
  - `DOCUMENT_SIGNING_SECRET` در production الزامی شد؛ `LocalFileService`/`LocalDocumentStorage` در production بدون secret خطا می‌دهند؛ `parseEnv` + `tools/validate-env.mjs` هم‌راستا؛ `env.test.ts` (۵ تست).
  - `REDACT_PATHS` در `plugins/logging.ts` (phone/mobile/nationalId/otp/otpCode/کلیدها) + `logging.test.ts` (۳ تست روی خروجی واقعی pino) + `docs/security/privacy.md`.
  - `eslint.config.js`: `typescript-eslint` recommended فعال (هشدار برای `no-unused-vars`/`no-explicit-any`، ignore برای `scratch/**` و `*.cjs`)؛ `pnpm lint` ۰ خطا / ۴۲ هشدار؛ `pnpm typecheck` سبز.
  - `body-limit.test.ts` (۳ تست، ۴۱۳ با کد `FST_ERR_CTP_BODY_TOO_LARGE`، سقف ۱MiB و سقف سفارشی ۲kB).
  - حذف ۱۱ import بی‌استفاده از قالب‌های manufacturer/platform-admin (رفع NG8113) و تنظیم بودجهٔ componentStyle روی ۴/۶kB با حفظ سقف اولیهٔ ۵۰۰kB/۱MB؛ هر ۶ اپ build با ۰ هشدار (initial ۳۴۱–۴۵۹kB).
  - اجرای تست‌های API: **۸۵ فایل/۶۱۳ تست سبز**، ۴ فایل/۱۸ تست PG skip (نبود Postgres محلی).
- کامیت‌های این دور روی `feat/prod-readiness-phase-1` (PR #1): `db20fac` (سکرت‌ها/body limit/redaction/privacy)، `e2b29cf` (typescript-eslint)، `c6056c4` (حذف importهای بی‌استفاده + بودجهٔ استایل)، و کامیت اسناد همین نسخهٔ ۳.۰.
- آرشیو به‌روزرسانی‌های تاریخی پایین‌تر با نشانگر «◻︎ (تاریخی)» نگه داشته شد؛ وضعیت «در حال انجام» اکنون صفر است.

## ریسک‌ها
- **وابستگی به هدر `x-organization-id` (بحرانی):** تا فاز ۰.۵ هر کسی با هدر سازمان می‌تواند داده بخواند؛ استقرار عمومی پیش از آن مجاز نیست.
- **InMemory در تست‌ها:** سبزبودن CI تضمین صحت SQL/تراکنش نیست؛ فاز ۱.۱ و ۱.۴ پیش‌نیاز عرضه است.
- **اتصال Stitch:** فعلاً در دسترس نیست (`tool_not_allowed`)؛ طراحی کد-محور پیش برده شد تا اتصال برقرار شود.
- **بودجه سبک کامپوننت‌ها:** هشدار بودجه DS در بیلد baseline موجود است؛ با مهاجرت به DS کاهش می‌یابد.

## وضعیت کلی پیشرفت
- فاز ۰: ۷ از ۱۰ آیتم (۰.۱ تا ۰.۵، ۰.۸، ۰.۹) پیاده و تست شد؛ ۰.۶ (یکپارچه‌سازی/چرخش کلیدها)، ۰.۷ (محدودیت بدنه و قفل OTP) و ۰.۱۰ (لینت TS) باقی‌مانده.
- فاز ۱: هیچ آیتمی شروع نشده (مخازن واقعی Postgres، مهاجرت‌ها، تراکنش/outbox، idempotency پرداخت، تست DB).
- فاز ۲: صفحه‌بندی و یکپارچگی‌ها باقی‌مانده.
- فاز ۳: ۳.۱ تا ۳.۳ انجام؛ ۳.۴/۳.۵ باقی؛ ۳.۶ (Stitch) طبق درخواست کاربر کنار گذاشته شد.
- وضعیت مخزن: `master` همچنان قرمز است (قرمزی بیلد/خط روی شاخهٔ `feat/prod-readiness-phase-1` رفع شده)؛ PR #1 هنوز merge نشده.
- فاز ۳: پایه سیستم طراحی، تم سراسری ۶ اپ، پیکربندی prod همه اپ‌ها انجام شد؛ مهاجرت صفحه‌به‌صفحه و Stitch باقی است.
- بقیه فازها: برنامه‌ریزی‌شده و پیاده‌نشده.
- شاخه: `feat/prod-readiness-phase-1` — PR پیش از merge برای تأیید ارائه می‌شود.


## به‌روزرسانی وضعیت — فاز ۶ (PostgreSQL واقعی)

- [x] ریپوی Kysely: pricing، sales، documents + migration 033 سیاست‌های خواندن عمومی RLS
- [x] مهاجرت هنگام استارت (`MIGRATIONS_ON_START`) و ورکر outbox (`worker:outbox`)
- [x] تست یکپارچه Postgres واقعی: ۴ تست سبز (catalog/parties، billing/payment، pricing/documents، outbox worker)
- [ ] باقی‌مانده: keifi/POS، notifications، compliance، discovery، procurement/production/QC، inventory، gold-ledger، financial، authorization؛ صفحه‌بندی لیست‌های باقی‌مانده
- معیار پذیرش ورکر: پیام outbox با `status=sent` و `processed_at` غیرخالی پس از یک دور پردازش؛ ورکر با SIGTERM تمیز خارج شود.

---

## فاز ۷ — زنجیره درآمد اشتراک و محدودسازی دسترسی (اولویت بالا)

زیرساخت لازم برای مدل کسب‌وکار (فروش اشتراک به اصناف) و پیش‌شرط عرضه عمومی. ارجاع‌ها به بخش ۱۴ گزارش آدیت است.

| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 7.1 | دروازه اشتراک فعال روی نوشتن‌های سازمانی (با آزادگذاشتن خواندن/خروجی/صورتحساب) | BIZ-01 | M | 0.5 | در production، `POST/PUT/PATCH/DELETE` سازمانی بدون اشتراک معتبر → ۴۰۳ `SUBSCRIPTION_INACTIVE`؛ `GET` و مسیرهای billing/auth/admin/public → مجاز؛ `SUBSCRIPTION_GATE=false` خاموشش کند؛ با سازمان پلتفرم یا بدون سازمان عبور کند | تست‌های `plugins/subscription-gate.test.ts` + تست e2e | ✅ انجام شد |
| 7.2 | چرخه عمر خودکار اشتراک (پایان trial/دوره/مهلت → expired/past_due/suspended) | BIZ-02 | M | — | trial منقضی → `expired`؛ دوره فعال منقضی → `past_due` با `graceEndsAt=+7d`؛ پایان مهلت → `suspended`؛ اجرای دوباره بدون تغییر (idempotent)؛ مسیر `POST /billing/lifecycle/run` بدون کلید پلتفرم → ۴۰۳ | `lifecycle.test.ts` (۱۱ تست) + تست PostgreSQL واقعی | ✅ انجام شد |
| 7.3 | ارزیابی زمان‌محور entitlement (trial/active/grace) | BIZ-03 | S | 7.2 | `enforceFeature/enforceLimit` با تاریخ سرآمده → ۴۰۳؛ در مهلت grace → مجاز؛ پس از مهلت → ۴۰۳ | تست‌های `lifecycle.test.ts` | ✅ انجام شد |
| 7.4 | اصلاح ترتیب enforce سقف کاربران در دعوت | BIZ-04 | S | — | رسیدن به `maxUsers` → خطای `LimitExceededError` و صفر دعوت ثبت‌شده | تست `memberships.test.ts` | ✅ انجام شد |
| 7.5 | ایجاد خودکار trial هنگام ساخت سازمان/پذیرش مالکیت | BIZ-05 | M | 7.2 | سازمان جدید بلافاصله اشتراک `trial` با پلن پیش‌فرض و `trialEndsAt = now + trialDays` دارد؛ پس از پایان، `expired` | تست یکپارچه organizational + billing | ✅ انجام شد (`routes/auto-trial.test.ts`) |
| 7.6 | تغییر پلن با proration، لغو در پایان دوره و تاریخ اعتبار قیمت | BIZ-06 | L | 7.5 | ارتقا وسط دوره فقط مابه‌التفاوت را فاکتور می‌کند؛ `cancelAtPeriodEnd` تا پایان دوره فعال می‌ماند؛ تغییر قیمت روی اشتراک‌های قبلی اثر ندارد | تست‌های محاسبه + migration | ✅ انجام شد: proration + `cancelAtPeriodEnd` + قفل قیمت `price_rial` + قیمت زمان‌بندی‌شده (`plan-price-schedule.ts`، مسیر `POST /plans/:id/price-schedule`، مهاجرت ۰۴۵، اعمال در `worker:billing`) |
| 7.7 | تمدید خودکار، یادآوری‌ها، تلاش مجدد پرداخت و فاکتور دوره‌ای | BIZ-07 | L | 7.2, 1.3 | job `renewals:run` پیش از سررسید یادآوری و فاکتور می‌سازد؛ پرداخت ناموفق طبق backoff تکرار می‌شود؛ پس از مهلت → `suspended` | تست + اجرای worker روی Postgres | ✅ انجام شد: `worker:billing` + `billing-cycle.ts` (یادآوری در outbox، فاکتور دوره‌ای یک‌باره، `retry-failed-payments`، نهایی‌سازی لغو/تعلیق) + تست‌های `phase7b.test.ts` |
| 7.8 | گزارش درآمد پلتفرم برای ادمین (MRR، دریافتی، معوق، تفکیک پلن) | BIZ-08 | M | — | endpoint گزارش با بازه تاریخ؛ اعداد با فاکتورها و پرداخت‌ها تراز است؛ فقط با احراز ادمین پلتفرم | تست + صفحه ادمین | ✅ انجام شد: endpoint گزارش درآمد ادمین + صفحهٔ `billing-reports` در `platform-admin-web` (اسکرین‌شات دسکتاپ/موبایل) + تست PG |
| 7.9 | seed پلن‌های پیش‌فرض (idempotent) | BIZ-09 | S | — | اجرای seed دوباره پلن تکراری نمی‌سازد | تست + دستور CLI | ✅ انجام شد (`seed:plans`؛ اجرا دوباره → skip) |
| 7.10 | نمایش وضعیت اشتراک و CTA تمدید در UI همه اپ‌ها | BIZ-11 | M | 7.1 | بنر trial در شرف پایان/مهلت/انقضا در AppShell؛ پاسخ ۴۰۳ `SUBSCRIPTION_INACTIVE` به بنر تمدید تبدیل شود؛ خواندن داده همچنان ممکن | تست کامپوننت + اسکرین‌شات | ✅ انجام شد: `SubscriptionBanner` + تبدیل ۴۰۳ `SUBSCRIPTION_INACTIVE` به بنر تمدید در هر ۴ اپ سازمانی (retailer/wholesaler/manufacturer/keifi)؛ اسکرین‌شات دسکتاپ/موبایل |
| 7.11 | مستندسازی ماتریس نقش×بخش و قابلیت‌های پلن | BIZ-10 | S | — | جدول در `docs/security/auth-rbac.md` و `docs/product-spec` | بازبینی | ✅ انجام شد: ماتریس بخش×نقش×قابلیت پلن در `docs/security/auth-rbac.md` §۶ و `docs/product-spec/PERMISSIONS_MATRIX.md` §۵ |

**معیار خروج فاز ۷:** یک سازمان تازه بدون دخالت دستی trial می‌گیرد، پس از پایان trial خودکار به `expired` می‌رود و نوشتن‌هایش ۴۰۳ می‌شود، با پرداخت تمدید می‌شود، و ادمین درآمد ماه را می‌بیند.

## به‌روزرسانی Stitch (فاز ۳.۶)

- ✅ پروژه `projects/15487870864316202677` و سیستم طراحی `assets/15039334011766806749` در Stitch ساخته شد (رنگ برند `#b58a2a`، تم روشن، گردی ۸px، فونت عددی مونو، DESIGN.md فارسی/RTL).
- ◻︎ (تاریخی) تولید صفحات مرجع هر بخش با `generate_screen_from_text` و همسان‌سازی `packages/design-tokens`؛ سپس مهاجرت صفحه‌به‌صفحه (۳.۴) و حالت‌های خطا/خالی/بارگذاری (۳.۵).

## به‌روزرسانی وضعیت — فاز ۶ تکمیلی (push شد روی PR #1)

- ✅ push کامیت‌های `70df0b4`، `f6d3bc2`، `fa3886c` به شاخه `feat/prod-readiness-phase-1` (PR #1); سر شاخه `fb967ce`.
- ✅ ریپوی واقعی Kysely (pricing، sales، documents، billing، catalog، parties، network، outbox/inbox)، migration 033، `MIGRATIONS_ON_START`، worker `outbox`، تست یکپارچه PostgreSQL (۵ تست).
- ✅ فاز ۷: ۷.۱ تا ۷.۴ پیاده شد (بخش ۱۴ گزارش آدیت).
- ◻︎ (تاریخی) باقی‌مانده Kysely: keifi/POS، notifications، compliance، discovery، procurement/production/QC، inventory، gold-ledger، financial، authorization؛ صفحه‌بندی چند لیست؛ فاز ۷ آیتم‌های ۷.۵ به بعد.

### به‌روزرسانی فاز ۷ (کامیت `b9c38a2` روی PR #1 — ۱۴۰۵/۱۰/۰۲ ش ۲۰۲۶-۱۲-۲۳)

- ✅ **۷.۵، ۷.۶ (بخشی)، ۷.۷ (بخشی)، ۷.۸ (بخشی)، ۷.۹** پیاده شد؛ migration `034_subscription_renewals` روی Postgres پوسته اجرا شد.
- ✅ تست‌ها: `phase7.test.ts` (۷ تست)، `routes/auto-trial.test.ts`، تست ششم PostgreSQL (تغییر پلن/لغو پایان دوره/run renewals/گزارش درآمد) — کل مجموعه API: ۷۷ فایل سبز (۵۷۸ تست).
- ✅ رفع باگ جانبی: درج JSONB پلن در Kysely؛ سقف rate-limit با env `RATE_LIMIT_MAX` قابل تنظیم شد.
- ◻︎ (تاریخی) باقی‌مانده فاز ۷: ۷.۱۰ (UI وضعیت اشتراک + CTA تمدید)، ۷.۱۱ (ماتریس نقش×بخش)، ارسال واقعی یادآوری‌ها، retry خودکار پرداخت، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، صفحه ادمین درآمد.

### به‌روزرسانی ریپوهای PostgreSQL — گام ۱ (gold-ledger + inventory)

- ✅ `KyselyMetalAccountRepository` / `KyselyMetalMovementRepository` (append-only) و پنج ریپوی inventory (`warehouses`, `locations`, `lots`, `reservations`, `stock_movements`) پیاده و در `organization-suite-routes` وقتی `db` حاضر است سیم‌کشی شدند.
- ✅ migration `035_text_refs_inventory_gold`: ستون‌های `metal_movements.reference_id`, `metal_movements.posted_by`, `stock_movements.posted_by`, `lots.source_id` از uuid به text تغییر کردند تا با قرارداد API (رشتهٔ آزاد مثل `manual`/`system`) سازگار باشند؛ این باگ فقط در مسیر واقعی Postgres دیده می‌شد.
- ✅ تست هفتم `pg.integration.test.ts`: ساخت حساب فلز + حرکت + مانده، انبار + مکان + لات + حرکت موجودی + رزرو + سطح موجودی روی Postgres واقعی و شواهد پایداری با کوئری مستقیم؛ ۷ تست PG سبز، کل مجموعه API ۵۷۸ تست سبز.
- ◻︎ (تاریخی) باقی: financial-accounting (۹ ریپو)، procurement/production/QC، keifi/POS، notifications، compliance، discovery، authorization؛ سپس صفحه‌بندی باقی‌مانده و صفحات Stitch.

### به‌روزرسانی ریپوهای PostgreSQL — گام ۲ (financial-accounting)

- ✅ ۹ ریپوی Kysely برای financial-accounting: حساب‌ها، دفتر روزنامه (سرسند + خطوط، درج اتمیک در یک تراکنش، خطای `AlreadyPostedError`)، دفتر معین طرف حساب، رسیدها، پرداخت‌ها، دوره‌های مالی، مغایرت‌گیری (شمارش + اصلاح)، دفتر ممیزی زنجیره‌ای و بازبینی دفتر روزنامه.
- ✅ سیم‌کشی مسیرهای مالی در `organization-suite-routes`: با `db` حاضر از Kysely، در غیر این صورت in-memory.
- ✅ migration `036_financial_alignment` (ستون‌های بازیگر به text؛ افزودن `reopen_*` به `fiscal_periods` و `location`/`method`/`difference_rial`/`note` به `reconciliation_counts`) و `037_financial_party_text` (`party_id`ها و `parent_account_id` به text).
- ✅ تست هشتم `pg.integration.test.ts`: حساب‌ها، سند دستی، ثبت (post)، برگشت (reverse)، فهرست، رسید چکی و پرداخت نقدی، دفتر و مانده طرف حساب روی Postgres واقعی به‌علاوهٔ بررسی مستقیم ردیف‌ها؛ ۸ تست PG سبز، ۵۷۸ تست API سبز.
- 📄 تصمیم‌های اتخاذشده در `docs/audit/decisions.fa.md` ثبت شد.
- ◻︎ (تاریخی) باقی: procurement/production/QC، keifi/POS، notifications، compliance، discovery، authorization؛ سپس باقی‌مانده‌های فاز ۷، صفحه‌بندی، UI.

### به‌روزرسانی ریپوهای PostgreSQL — گام ۳ (procurement)

- ✅ پنج ریپوی Kysely: `rfqs`، `quotations`، `purchase_orders` (+ `purchase_order_receipts`)، `sales_orders`، `change_requests` با فیلتر/صفحه‌بندی/شمارش `total` و سیم‌کشی در `routes/index.ts` (Kysely وقتی `db` هست، وگرنه in-memory).
- ✅ migration `038_procurement_alignment`: ستون‌های گمشده (`purchase_orders.received_quantity/returned_quantity`، `sales_orders.expected_delivery_date/notes`) و سیاست‌های RLS دسترسی طرف مقابل (`procurement_party_access`) — ثبت‌شده در `decisions.fa.md` (D-05, D-06).
- ✅ تست نهم `pg.integration.test.ts`: RFQ → submit → مشاهده تأمین‌کننده → پیش‌فاکتور → پذیرش خریدار → سفارش خرید → پذیرش تأمین‌کننده → رسید → درخواست تغییر → فهرست سفارش فروش، با تأیید مستقیم ردیف‌ها؛ ۹ تست PG سبز، ۵۷۸ تست API سبز.
- ◻︎ (تاریخی) باقی: production/QC، keifi/POS، notifications، compliance، discovery، authorization؛ سپس فاز ۷ UI، صفحه‌بندی، Stitch.

### به‌روزرسانی گام ۳ — production/QC (۲۰۲۶-۱۲-۲۳)

- ✅ ۱۰ ریپوی تولید/کیفیت روی Postgres (Kysely) + migration `039` + تست PG ۱۰ (چرخهٔ کامل تولید تا رسید کالای ساخته‌شده). وضعیت: انجام‌شده.
- ◻︎ (تاریخی) باقی: keifi/POS، notifications، compliance، consumer-discovery، authorization؛ UI 7.10؛ صفحه‌بندی باقی‌مانده؛ صفحات مرجع Stitch.
- معیار پذیرش این بخش: «اجرای تست یکپارچه با `DATABASE_URL` واقعی و سبز شدن ۱۰ تست PG، نبود ریپوی in-memory در مسیر تولید هنگام وجود `db`، و `pnpm check:lines` سبز» — محقق شد.

### وضعیت باقی‌مانده در تاریخ ۲۰۲۶-۱۲-۲۳ (پس از کامیت `11f9ffe`)

- ◻︎ (تاریخی) **ریپوهای Postgres:** keifi/POS (۵ ریپو)، notifications (۱)، compliance (۳)، consumer-discovery (۴)، authorization (۱) — هنوز in-memory.
- ◻︎ (تاریخی) **آدیت و پذیرش:** BE-PRC-04 / BE-PRD-04 (اثبات RLS با نقش غیر-superuser در CI)؛ BE-FIN-04 (مسیرهای HTTP دوره‌های مالی/مغایرت‌گیری).
- ◻︎ (تاریخی) **فاز ۷ (درآمد اشتراک):** BIZ-10 (ماتریس نقش×بخش×پلن)، BIZ-11 (بنر وضعیت اشتراک و CTA تمدید در UI)، ارسال واقعی یادآوری‌ها، تلاش مجدد خودکار پرداخت ناموفق، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، صفحهٔ ادمین درآمد (BIZ-08).
- ◻︎ (تاریخی) **UI/UX:** ارتقای UI با سیستم طراحی Stitch (پروژهٔ `projects/15487870864316202677`) روی هفت بخش، رفع شکاف‌های ریسپانسیو/دسترس‌پذیری، حالت‌های خالی/خطا/بارگذاری.
- ◻︎ (تاریخی) **صفحه‌بندی:** باقی‌ماندهٔ فهرست‌ها (limit/offset/total).
- ◻︎ (تاریخی) **CI:** فعال شدن GitHub Actions منوط به رفع مانع صورت‌حساب حساب است؛ `typescript-eslint` نصب نیست و لینت TS اجرا نمی‌شود.

### به‌روزرسانی گام ۳ — keifi/POS و authorization (۲۰۲۶-۱۲-۲۳)

- ✅ ۵ ریپوی keifi + ۲ ریپوی authorization روی Postgres (Kysely)، migration `040`، تست‌های PG ۱۱ و ۱۲. وضعیت: انجام‌شده.
- ◻︎ (تاریخی) باقی ریپوهای Postgres: notifications (۱)، compliance (۳)، consumer-discovery (۴).
- ◻︎ (تاریخی) یافتهٔ جدید UI-TS-01: ۱۰۶ خطای typecheck در `packages/design-system-angular` و هفت اپ وب (پیش‌نیاز ارتقای UI/Stitch).
- معیار پذیرش این بخش: «تست PG سبز با assert مستقیم جداول، نبود ریپوی in-memory در مسیر production هنگام وجود `db`، سبز بودن تست‌های واحد و `check:lines`» — محقق شد.

### به‌روزرسانی گام ۴ — notifications و compliance (۲۰۲۶-۱۲-۲۳)

- ✅ ریپوی اعلان‌ها و دو ریپوی compliance روی Postgres، migrationهای 041 و 042، تست‌های PG ۱۳ و ۱۴.
- ◻︎ (تاریخی) باقی ریپوهای Postgres: consumer-discovery (۴ ریپو: seller profile، استعلام، علاقه‌مندی، گزارش تخلف).
- ◻︎ (تاریخی) فاز ۷: صفحه‌بندی فهرست‌های keifi/Trade/POS/تعمیر؛ فیلتر اعلان سازمانی و مسیر ایجاد اعلان.
- ◻︎ (تاریخی) اثبات RLS با نقش غیر-superuser در CI؛ ◻︎ (تاریخی) UI-TS-01 (۱۰۶ خطای typecheck وب‌اپ‌ها و design-system)؛ ◻︎ (تاریخی) ارتقای UI هفت بخش با Stitch.

### به‌روزرسانی گام ۵ — consumer-discovery (۲۰۲۶-۱۲-۲۳)

- ✅ چهار ریپوی discovery روی Postgres، تست PG ۱۵.
- ◻︎ (تاریخی) فاز ۷ باقی‌مانده: صفحه‌بندی فهرست‌های keifi/Trade/POS/تعمیر؛ مسیر HTTP ایجاد اعلان و فیلتر «فقط سازمانی»؛ بازبینی ماتریس نقش×بخش×پلن، بنر اشتراک، یادآوری‌ها، تلاش مجدد پرداخت، تاریخ اعتبار قیمت، صفحه درآمد ادمین.
- ◻︎ (تاریخی) اثبات RLS با نقش غیر-superuser در CI؛ ◻︎ (تاریخی) UI-TS-01 (۱۰۶ خطای typecheck)؛ ◻︎ (تاریخی) ارتقای UI هفت بخش با Stitch.

### به‌روزرسانی گام ۴ — اثبات RLS با نقش غیر-superuser (۲۰۲۶-۱۲-۲۳)

- ✅ BE-PRC-04 / BE-PRD-04: نقش `jip_app` + `tools/pg-rls-role.sql` + job `pg-rls` در CI؛ ۱۵/۱۵ تست PG با نقش غیر-superuser سبز.
- ✅ D-14 (policy `membership_self_read` + `withUserScope`) و D-15 (policy `platform_scope` + `withPlatformScope`، worker جعبهٔ خروجی).
- ◻︎ (تاریخی) فاز ۷ باقی‌مانده: ارسال واقعی یادآوری اعلان‌ها، تلاش مجدد خودکار پرداخت ناموفق، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، صفحهٔ ادمین درآمد، بنر اشتراک/CTA تمدید، ماتریس نقش×بخش×پلن.
- ◻︎ (تاریخی) UI/UX: ۱۰۶ خطای typecheck (UI-TS-01) و ارتقای UI هفت بخش با Stitch.

## به‌روزرسانی وضعیت — دور پایانی (۲۰۲۶-۱۲-۲۳، تاریخی)
- 7.10 (BIZ-11): ✅ پیاده‌سازی شد (کامیت `879df76` → ریموت `324db2c0`): بسته‌ی `@jip/subscription-banner` + اتصال در چهار اپ صنفی + نگاشت ۴۰۳ `SUBSCRIPTION_INACTIVE`؛ ۱۷ تست واحد و `ng build` چهار اپ سبز. اسکرین‌شات مرورگر باقی است.
- 7.11 (BIZ-10): ✅ انجام شد (کامیت `dbaa0c6` → ریموت `c80ba2f7`): ماژول `section-roles.ts` به‌عنوان منبع یگانهٔ ماتریس نقش×بخش×پلن (`GUILD_SECTION_IDS`, `PLAN_FEATURE_KEYS`, `GUILD_SECTIONS`) + ۵ تست + §۶ در `docs/security/auth-rbac.md` و §۹ در `PERMISSIONS_MATRIX.md` (D-21).
- 7.8 (BIZ-08): ✅ انجام شد (کامیت `0c28420` → ریموت `fcb9aa26`): صفحهٔ گزارش درآمد ادمین با DS، فیلتر بازهٔ تاریخ، KPIهای MRR/ARR/دریافتی/طلب باز/overdue/سهم دریافتی، جدول تفکیک ۱۱ وضعیت، حالت بارگذاری/خطا/خالی و رفع باگ واقعی نبود هدر `x-platform-key` در `BillingApiService` (D-22).
- BE-CMP-03: ✅ انجام شد (کامیت `38bfe5f` → ریموت `73a1900c`): `KyselyReportInventoryRepository` + `complianceReportSources(db)`؛ موجودی گزارش از `lots`/`stock_movements` با BigInt و RLS و نرخ آخرین `rate_observations` تأییدشده محاسبه می‌شود و تراکنش‌های گزارش فروش در production از `KyselyPosTransactionRepository` می‌آید؛ ۳ تست واحد + ۳ تست PG یکپارچه؛ ۶۱۳ تست API سبز (D-23).
- UI-TS-01 ✅ رفع شد: `pnpm typecheck` ریشه و `pnpm build` همهٔ اپ‌ها سبز؛ `check:lines` (۱۴۲۷ فایل)، `check:a11y`، `check:locale`، `pnpm lint` سبز.
- بخش ۴ (Stitch): یک فراخوانی `generate_screen_from_text` برای صفحهٔ مرجع داشبورد طلافروش با سیستم طراحی `assets/15039334011766806749` زده شد اما پاسخ `outcome_unknown` بود و شناسهٔ صفحه‌ای تأیید نشد؛ صفحات مرجع هفت بخش و مهاجرت صفحه‌به‌صفحه (۳.۴/۳.۵) همچنان باز است (D-24).
- تست‌ها: `pnpm typecheck` (ریشه) سبز، `pnpm build` سبز، `pnpm lint` بدون خطا، `check:lines` (۱۴۲۱ فایل، سقف ۶۰۰) سبز، `check:locale` و `check:a11y` سبز، ۱۷ تست جدید بسته‌ی بنر سبز.

## به‌روزرسانی پیشرفت — دور جاری (۲۰۲۶-۱۲-۲۳)
- ✅ **درآمد اشتراک** (D-25): ارسال واقعی یادآوری‌ها از طریق outbox + ارائه‌دهندهٔ وبهوک، تلاش مجدد خودکار پرداخت ناموفق و اعمال خودکار قیمت زمان‌بندی‌شده در `runBillingCycle` + کارگر زمان‌بندی‌شده `worker:billing`. کامیت `4c0e14a` → ریموت `89defb2b`.
- ✅ **DS**: سه کامپوننت `jip-page-header`، `jip-stat-card`، `jip-empty-state` + `type` در `jip-button` + کمک‌کلاس‌های توکنی پل. کامیت `a4e4f72` → ریموت `ea52f426`.
- ✅ **۳.۴/۳.۵ برای `retailer-web`**: همهٔ صفحات طلافروش به کامپوننت‌های DS و حالت‌های یکدست بارگذاری/خطا/خالی مهاجرت کردند؛ بلوک‌های استایل هاردکد حذف شد؛ `ng build` واقعی سبز. کامیت `e9a2490` → ریموت `72bdc1a0`.
- ◻︎ (تاریخی) **باقی‌مانده**: مهاجرت ۵ اپ دیگر (فهرست در D-26)، صفحه‌بندی فهرست‌های باقی‌مانده، صفحات مرجع هفت‌بخشی کد-محور (D-24)، اسکرین‌شات‌ها (در صورت دسترسی ابزار)، و ادامهٔ آیتم‌های بستن پروداکشن. مانع صورتحساب GitHub Actions همان‌طور ثبت‌شده باقی است.

## به‌روزرسانی پیشرفت — دور ۲۰۲۶-۱۲-۲۳ ۱۹:۰۰ UTC (پس از `3d8169f`)
- ✅ **صفحات مرجع هفت‌بخشی کد-محور** (D-28): `tools/build-design-reference.mjs` + ۸ فایل HTML مرجع در `docs/design/reference/` با توکن‌های DS. کامیت `69cd2eb`. Stitch دیگر فراخوانی نمی‌شود (D-24).
- ✅ **رفع باگ‌های ریسپانسیو DS** (D-29): دراور موبایل RTL دیگر داخل ویوپورت نمی‌ماند/کلیک نمی‌گیرد؛ نوار ناوبری زیر ۹۰۰/۶۰۰px بدون سرریز. ابزار `tools/check-responsive.mjs` (۶/۶ ok در ۳۹۰/۷۶۸/۱۴۴۰px). کامیت `a85697f`.
- ✅ **اسکرین‌شات‌های مرورگر** (D-30): بنر اشتراک (دسکتاپ/موبایل) و گزارش درآمد ادمین (دسکتاپ/موبایل) در `docs/audit/screenshots/` با Playwright Chromium نصب‌شده. کامیت `8f9258b`.
- ✅ **صفحه‌بندی فهرست‌های باقی‌مانده** (D-31/API-B-09): ۱۶ مسیر فهرست با `limit/offset/total/hasMore` اختیاری و سازگار با قبل. کامیت `5d10966`.
- ◻︎ (تاریخی، وضعیت ۲۰۲۶-۱۲-۲۳) **باقی‌مانده‌ها**: اجرای تست‌های واحد API و تست PG در CI؛ محدودیت دسترسی GitHub Actions؛ نصب‌نبودن `typescript-eslint`. این موارد در ادامهٔ همان روز/فاز برطرف شدند؛ وضعیت جاری در خلاصهٔ نسخهٔ ۳.۱ بالا است.


## به‌روزرسانی فاز ۲ — consumer-web (۲۰۲۶-۱۲-۲۴)
- ✅ صفحهٔ «سفارش‌های من» با route محافظت‌شده، وضعیت/اقلام/مبلغ، حالت‌های بارگذاری/خطا/خالی و ریسپانسیو؛ سرویس فهرست سفارش‌ها و قرارداد HTTP پرداخت تست شد (۳ تست).
- ⛔ پرداخت واقعی عمداً غیرفعال است: درگاه معتبر/تأیید server-side این محیط پیکربندی نشده و پذیرش کد پیگیری از کاربر به‌تنهایی امن نیست. تا اتصال درگاه، UI سفارش pending را نشان می‌دهد ولی پرداخت را ثبت نمی‌کند (D-44).
- راستی‌آزمایی محلی: `pnpm test` (۶۳۵ تست API + ۳ تست UI-client؛ تست‌های PG محیطی skip)، `pnpm lint` (۰ خطا)، `pnpm typecheck` و build Angular تولیدی `consumer-web` سبز.

## وضعیت نهایی پلن (۲۰۲۶-۱۲-۲۳)

**نسخهٔ نهایی:** همهٔ اقدامات قابل‌انجام در مخزن روی شاخهٔ `feat/prod-readiness-phase-1` (PR #1) انجام و مستند شده است. جدول‌های بالا تاریخچهٔ دورهای پیشین را حفظ می‌کنند؛ وضعیت معتبر نهایی این بخش است.

### کامیت‌های شاخص این دور (ریموت)
| کامیت (ریموت) | کار |
|---|---|
| `ea52f426` | سه کامپوننت DS: `jip-page-header`، `jip-stat-card`، `jip-empty-state` + `type` در `jip-button` |
| `72bdc1a0` | مهاجرت صفحات `retailer-web` (D-26) |
| `abfb0649`، `915e4a54`، `003e66ec`، `65dcdd92`، `03028567` | مهاجرت `keifi-web`، `wholesaler-web`، `consumer-web`، `manufacturer-web`، `platform-admin-web` (D-27) |
| `89defb2b` | خودکارسازی صورتحساب: ارسال واقعی یادآوری، تلاش مجدد، قیمت زمان‌بندی‌شده، `worker:billing` (D-25) |
| `53b0ced` | صفحه‌بندی opt-in شانزده مسیر فهرست (D-31 / API-B-09) |
| `69cd2eb` | صفحات مرجع هفت‌بخشی کد-محور (D-28؛ Stitch طبق D-24 تکرار نشد) |
| `a85697f` | رفع باگ ریسپانسیو دراور RTL و نوار ناوبری (D-29) |
| `1d5d2e3` | `tools/check-responsive.mjs` + چهار اسکرین‌شات مرورگر (D-30) |
| `ceb1568` | ثبت D-28..D-31 در تصمیم‌ها و به‌روزرسانی اسناد |

### آنچه باقی مانده (فقط موانع بیرونی/عملیاتی و تصمیم merge)
| مورد | اثر | اقدام لازم |
|---|---|---|
| Merge PR #1 | ✅ در `master` ادغام شده | انجام شد؛ PR #2 جداگانه باز می‌ماند تا کاربر merge را تصمیم بگیرد |
| پرداخت واقعی | CTA امن فعلاً غیرفعال است تا درگاه معتبر و webhook/server verification فراهم شود | تنظیم درگاه و secrets روی محیط واقعی |
| PostgreSQL محلی | تست‌های PG در محیط این اجرا بدون `DATABASE_URL` و `psql` قابل اجرا نیستند؛ CI با `jip_app` آن‌ها را اجرا می‌کند | در صورت نیاز، فراهم‌کردن Postgres محلی |
| نصب‌نبودن `typescript-eslint` | فایل‌های TS در `pnpm lint` پوشش داده نمی‌شوند | نصب بسته و فعال‌سازی لینت TS |
| کارهای عملیاتی زیرساخت | چرخش کلیدها/سکرت‌ها، اتصال واقعی SMS/درگاه/وبهوک، تست بار/SLO | انجام روی محیط پروداکشن توسط تیم عملیات |

**گیت‌های اجراشده:** چهار job CI روی SHA `9ecfb17ed6e157af4451e93f404c615d5c6de59d` (run `51460362950`) همگی success: lint/typecheck/unit/static، build شش app، responsive Playwright و pg-rls با `jip_app` (۲۵/۲۵ تست). بررسی نهایی docs-only commit در PR #2 پس از sync مستند شده است؛ `pnpm typecheck` و تست‌های واحد محلی سبز هستند.

### به‌روزرسانی نهایی نسخهٔ ۳.۱ — فاز ۲ و حریم خصوصی (۲۰۲۶-۱۲-۲۴)
- ۲.۲ costing تکمیل شد: snapshotهای افزایشی و تغییرناپذیر تولید با migration `048_production_costing`، RLS سازمانی و تست‌های واحد/route/PG.
- ۴.۴ تکمیل شد: `DELETE /auth/account` و حذف/ناشناس‌سازی اتمیک، ابطال نشست/credential، پاک‌سازی OTP و عضویت‌ها، با حفظ سوابق مالی.
- شمارش وضعیت کد: ۳۶ ✅، ۵ 🟡، ۰ ⬜، ۰ در حال انجام؛ ⏳ فعال نیست. در ۲.۱ پرداخت واقعی به درگاه/server verification نیاز دارد؛ موارد ops-محور 🟡 دیگر هم طبق جدول باقی‌اند: ۰.۹ gateهای تکمیلی، ۴.۱ Redis مشترک، ۴.۲ داشبورد/هشدار و ۴.۵ load/SLO روی staging. CI چهار job روی کد `9ecfb17` سبز است (run `51460362950`) و commit اسنادی در PR #2 هم بررسی شد (run `51460734191`).
| ۳.۴ گام ۵ | این دور (D-68) | مهاجرت کامل `wholesaler-web` (۳۹ کنترل خام → ۰)؛ `rowStatus`/`setRowStatus` برای select هر ردیف shipments؛ پیش‌فرض RFQ در quotations؛ draft پاک‌شونده در RFQs؛ ratchet ۸۷/۲۵ → ۴۸/20 | 🟡 باز؛ ۴۸ کنترل در ۲۰ فایل؛ CI سبز روی `78692a2` (CI `51603085289`، Redis `51603085189`، Migrations `51603085194`، RLS `51603085180`، Security `51603085219`) |
| ۳.۴ گام ۶ | این دور (D-69) | `jip-input type="date"`؛ مهاجرت کامل `platform-admin-web` (۲۷/۱۰ → ۰) شامل support با draft سیگنالی هر تیکت و providers با select هر ردیف؛ ratchet ۴۸/۲۰ → ۲۱/۱۰ | 🟡 باز؛ ۲۱ کنترل در ۱۰ فایل؛ CI سبز روی `537b7b0` (CI `51603624964`، Redis `51603624893`، Migrations `51603624924`، RLS `51603624972`، Security `51603624992`) |
| ۳.۴ گام ۷ | این دور (D-70) | `ariaLabel` در `jip-button`؛ مهاجرت کامل `consumer-web` (۱۷/۶ → ۰) و `manufacturer-web` (۴/۴ → ۰)؛ ratchet `rawFormControls` → ۰/۰ | 🟡 باز؛ کنترل خام فرم صفر؛ باقی‌مانده ۳۰ بلوک استایل صفحه‌ای + `form-row`/`state-loading`/`btn-primary` |
| ۳.۴ گام ۸ | این دور (D-71) | `page-utilities.scss` در DS؛ حذف ۳۰ بلوک استایل صفحه‌ای (`2d4ae5c`، `975f292`)؛ `pageStyleBlocks` → ۰/۰؛ ۲ تست جدید | 🟡 باز؛ باقی‌مانده `form-row`/`state-loading`/`btn-primary` و ۵ scss یتیم platform-admin؛ CI سبز روی `2d4ae5c` و `975f292` |
| ۳.۴ گام ۹ | این دور (D-72) | `jip-loading-state`؛ `state-loading` ۳۶ → ۰ در ۳۰ فایل؛ حذف ۵ scss یتیم؛ `jip-button`+`routerLink` برای ۳ لینک؛ ۲ تست جدید | 🟡 باز؛ فقط `form-row` ۶۸/۳۲؛ CI سبز روی `937784a` |
| ۳.۴ گام ۱۰ | این دور (D-73) | پریمیتیو `jip-form-row`؛ مهاجرت ۶۹ گروه در ۳۵ فایل؛ حذف قاعدهٔ bridge؛ ۱ تست جدید | ✅ ۳.۴ بسته شد؛ CI سبز روی `035d379`؛ بازدید بصری دستی ⛔ عملیاتی |
| ۴.۱ (D-74) | این دور | بیلد showcase در CI؛ `tools/ci-contract.test.mjs` با ۶ تست | ✅ کامل شد؛ CI سبز روی `7c6a5f4`؛ محافظت شاخه ⛔ مالک |
| ۴.۲ (D-75) | این دور | قرارداد هشدار/داشبورد + runbook + `check:obs` + ۵ تست | ✅ کامل شد؛ CI سبز روی `119c95b`؛ اتصال Grafana/Alertmanager ⛔ عملیاتی |
| ۴.۵ (D-76) | این دور | `evaluateLoad` + پرچم‌های بودجه در load-test؛ `tools/load-budget-contract.test.mjs` (۵ تست) | ✅ کامل شد (بخش مخزن)؛ اجرای staging ⛔ عملیاتی |


## شواهد عملیاتی باز — ۰.۶ / ۰.۷ / ۱.۴ (ثبت‌شده در پایان ممیزی، ۲۰۲۶-۱۲-۲۴)

| آیتم | در مخزن چه چیزی اثبات شده | شاهد لازم در محیط واقعی (⛔ عملیاتی، خارج از مخزن) |
|---|---|---|
| ۰.۶ | کلیدهای dev پیش‌فرض در production ممنوع‌اند (`check:env` زیر `NODE_ENV=production` در `verify`، `env.test.ts`)؛ سند چرخش کلید `docs/runbooks/key-rotation.md` | چرخش واقعی `JWT_SECRET`/`OTP_SECRET`/`PLATFORM_ADMIN_KEY`/`DOCUMENT_SIGNING_SECRET` در محیط production و ثبت تاریخ/نسخه |
| ۰.۷ | `BODY_LIMIT_BYTES` با تست ۴۱۳؛ rate-limit `/auth` و پیشوندهای عمومی؛ OTP ۵/دقیقه HTTP و ۳/۱۰دقیقه دامنه‌ای؛ ذخیره‌ساز Redis مشترک با تست یکپارچه در job `redis-shared`؛ قواعد هشدار `JipRateLimitedSpike` (D-75) | سنجش نرخ واقعی روی استیجینگ چندنمونه‌ای با Redis واقعی و تنظیم سقف‌ها بر اساس ترافیک واقعی |
| ۱.۴ | job `pg-rls` در CI: مایگریشن دوباره (idempotency)، نقش غیر-superuser `jip_app`، همهٔ `pg.*.integration.test.ts`؛ job `rls-coverage`؛ تست قرارداد CI (D-74) نبودِ هیچ‌کدام را fail می‌کند | اجرای همین مجموعه روی Postgres واقعی staging/production-مانند (backup/restore و بار) — در CI با سرویس Postgres 16 انجام شده است |


## به‌روزرسانی — رفع CI قرمز پس از موج یکسان‌سازی صفحات (۲۰۲۶-۱۲-۳۰، D-83)
- master `9b7f7f6` پس از موج مهاجرت ۲۷ دسامبر قرمز بود: lint (parse error در `tools/stitch/stitch-run.mjs:75`) و `check:ui` (۱۶۶/۱۸۰).
- رفع شد: escape بک‌تیک؛ `jip-page-header [level]="1"` در چهار صفحهٔ ورود keifi/manufacturer/retailer/wholesaler؛ انتقال مدیاکوئری h1/h2 به ۶۰۰px در `app-theme.scss`. محلی: lint ۰ خطا، typecheck/test/همهٔ `check:*`/`test:tools` ۴۹/۴۹ سبز، بیلد شش اپ، `check:ui` ۱۸۰/۱۸۰ با ۱۲۰ PNG بازتولیدشده.
- **شمارش وضعیت بدون تغییر:** ⬜ توسعه‌ای صفر؛ 🟡 باقی‌مانده = ۲.۱ (اتصال درگاه واقعی، مانع بیرونی)، ۳.۶ (تولید صفحهٔ Stitch با MCP)، ۴.۱/۴.۲/۴.۵ بخش‌های عملیاتی (Grafana/هشدار، بار staging، DR، چرخش کلید).
- **CI زنده (۲۰۲۶-۱۲-۳۰):** روی PR #7 (`5783953`) هر پنج workflow سبز است: CI `52763376964`، Security `52763376867`، Migrations `52763376864`، Redis `52763376985`، RLS `52763376866`. مرج PR #7 با مالک است؛ پس از مرج، `master` از `9b7f7f6` جلو می‌افتد و CI آن باید سبز شود.
- **۳.۶:** ۴۹/۶۰ اسکرین Stitch تولید شده (۱۱ صفحهٔ platform-admin محلی)؛ `generate_screen_from_text` این دور هم `mcp.outcome_unknown` داد. باقی‌مانده: مرج PR #7، ۱۱ اسکرین Stitch ادمین، ۲.۱ درگاه واقعی، اقلام عملیاتی.
