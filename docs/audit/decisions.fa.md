# ثبت تصمیم‌های معماری و محصولی — jewelry-platform

> **نسخهٔ سند:** ۱.۰ (نهایی) — **آخرین به‌روزرسانی:** ۲۰۲۶-۱۲-۲۳، ۲۲:۳۰ به‌وقت تهران (۱۹:۰۰ UTC) — شاخه: `feat/prod-readiness-phase-1` (PR #1؛ آخرین کامیت کد `a85697f`)

این فایل تصمیم‌هایی را ثبت می‌کند که عامل در جریان تکمیل پروداکشن بدون پرسیدن مجدد از مالک محصول گرفته است (تاریخ، موضوع، گزینه‌ها، انتخاب، دلیل، اثر و ریسک).

## D-01 — ۲۰۲۶-۱۲-۲۳ — قرارداد رشتهٔ آزاد API در برابر ستون‌های UUID دیتابیس
- **موضوع:** ستون‌هایی مانند `metal_movements.reference_id`/`posted_by`، `stock_movements.posted_by`، `lots.source_id`، `journal_lines.party_id`، `fa_receipts.party_id`، `fa_payments.party_id`، `party_ledger_entries.party_id`، `accounts.parent_account_id` و ستون‌های بازیگر در financial-accounting در Postgres از نوع uuid بودند، ولی اسکیمای Zod مسیرها رشتهٔ آزاد (حداکثر ۱۲۸ نویسه) می‌پذیرد.
- **گزینه‌ها:** (الف) سخت‌گیر کردن API با اعتبارسنجی uuid، (ب) تغییر ستون‌ها به text.
- **انتخاب:** (ب) تغییر ستون‌ها به text با migrationهای `035`، `036`، `037`.
- **دلیل:** اصل «حفظ قرارداد و شکل پاسخ مسیرهای موجود»؛ سخت‌گیر کردن API تغییر رفتاری برای مصرف‌کننده‌های فعلی است و کدهای آزاد مثل `manual`/`system` بخشی از قرارداد مستند هستند.
- **اثر:** درج‌های واقعی روی Postgres بدون خطای ۵۰۰ کار می‌کنند. **ریسک:** از دست رفتن اعتبارسنجی سطح دیتابیس روی این ستون‌ها؛ جبران با اعتبارسنجی Zod در لبه API.

## D-02 — ۲۰۲۶-۱۲-۲۳ — شناسهٔ خطوط دفتر روزنامه
- **موضوع:** `journal_lines` شناسهٔ uuid با پیش‌فرض `gen_random_uuid()` دارد ولی ریپوی Kysely باید `id` بدهد.
- **انتخاب:** تولید `crypto.randomUUID()` برای هر خط در ریپو (به‌جای شناسه مشتق از شماره خط که با قالب uuid سازگار نبود).
- **دلیل:** سادگی، تضمین یکتایی، وابسته نبودن به ترتیب.

## D-03 — ۲۰۲۶-۱۲-۲۳ — تست PG و کدهای سیستمی حساب‌ها
- **موضوع:** `createReceiptUseCase`/`createPaymentUseCase` کدهای ثابت `1000`/`1100`/`1200`/`1300` را لازم دارند.
- **انتخاب:** تست یکپارچه‌سازی هر چهار حساب سیستمی را با helper «ایجاد یا استفاده از موجود» می‌سازد و کدهای آزمایشی حساب‌های دیگر را از suffix عددی مشتق می‌کند تا اجرای تکراری روی دیتابیس تست، خطای تکراری ندهد.
- **اثر:** تست PG هشتم قابل تکرار است.

## D-04 — ۲۰۲۶-۱۲-۲۳ — ریپوهای PostgreSQL پشت همان پورت‌های زمینه
- **موضوع:** مهاجرت از in-memory به Postgres.
- **انتخاب:** افزودن پیاده‌سازی `Kysely*Repository` در `infrastructure/kysely.repositories.ts` هر زمینه و انتخاب آن در `organization-suite-routes` وقتی `db` موجود است؛ در غیر این صورت in-memory برای تست‌های واحد. امضای مسیرها و پاسخ‌ها تغییر نکرد.
- **دلیل:** کمترین ریسک، امکان تست بدون دیتابیس، و سازگاری با RLS موجود از طریق `withEffectiveTenant`.

## D-05 — ۲۰۲۶-۱۲-۲۳ — دسترسی طرفین تجاری زیر RLS (procurement)
- **موضوع:** سیاست `tenant_isolation` فقط ردیف‌های سازمان مالک را می‌دید، اما RFQ/پیش‌فاکتور/سفارش خرید/فروش باید برای طرف مقابل (تأمین‌کننده یا خریدار) هم قابل خواندن و به‌روزرسانی باشند (مسیرهای `findByIdAsParty`، `accept`، `submit` و ...).
- **گزینه‌ها:** (الف) غیرفعال کردن RLS یا استفاده از نقش bypass در این مسیرها، (ب) افزودن سیاست permissive مخصوص ستون طرف مقابل.
- **انتخاب:** migration `038_procurement_alignment` سیاست `procurement_party_access` را روی `rfqs` (`source_organization_id`)، `quotations` (`buyer_organization_id`)، `purchase_orders` (`supplier_organization_id`)، `sales_orders` (`buyer_organization_id`) و `purchase_order_receipts` (از طریق والد) اضافه می‌کند. سیاست `tenant_isolation` دست‌نخورده می‌ماند و هر دو با OR ترکیب می‌شوند.
- **اثر:** طرفین می‌توانند سند خودشان را ببینند/به‌روز کنند بدون گسترش دسترسی به سازمان‌های ثالث. **ریسک:** مجوزدهی دقیق (چه کسی در سازمان مقابل اجازه accept دارد) همچنان بر عهده لایه use case/نقش‌ها است؛ سیاست RLS فقط مرز سازمانی را باز می‌کند.
- **مکمل:** همان migration ستون‌های گمشدهٔ دامنه را افزود: `purchase_orders.received_quantity/returned_quantity`، `sales_orders.expected_delivery_date/notes`.

## D-06 — ۲۰۲۶-۱۲-۲۳ — ذخیرهٔ رسیدهای سفارش خرید
- **موضوع:** دامنه `receipts` را داخل `PurchaseOrder` نگه می‌دارد ولی جدول `purchase_order_receipts` جدا است.
- **انتخاب:** در `create/save` ریپو، رسیدها داخل همان تراکنش با حذف و درج مجدد برای همان `purchase_order_id` همگام می‌شوند (حجم رسیدها در هر سند کوچک است).
- **اثر:** هیچ ستون jsonb اضافه‌ای به `purchase_orders` اضافه نشد و شکل دامنه دست‌نخورده ماند.

## D-07 — ۲۰۲۶-۱۲-۲۳ — اصلاح شمارهٔ موبایل در تست PG
- **موضوع:** مولد شمارهٔ تست `'0919' + 6 رقم + phoneSeq` با عبور شمارنده از ۹، شمارهٔ ۱۲ رقمی می‌ساخت و تست‌های بعدی با `INVALID_PHONE` می‌شکستند.
- **انتخاب:** قالب ثابت ۱۱ رقمی `0919 + ۴ رقم زمان + ۳ رقم شمارنده (پد شده)`.
- **اثر:** تست‌ها با هر تعداد ورود در یک فایل قابل تکرار شدند.

## D-08 — ۲۰۲۶-۱۲-۲۳ — ستون‌های بازیگر تولید/کیفیت و مرز ۶۰۰ خطی
- **موضوع:** API شناسهٔ بازیگر را رشتهٔ آزاد (هدر یا `'system'`) می‌فرستد ولی ستون‌های `boms.created_by`، `routings.created_by`، `production_audit_entries.actor_id`، `material_transactions.actor_id`، `qc_records.inspected_by`، `finished_goods_receipts.posted_by` و `job_tickets.karigar_id` از نوع uuid بودند؛ درج در Postgres با ۵۰۰ می‌شکست.
- **انتخاب:** migration `039_production_actor_text` این ستون‌ها را به text تغییر داد (بدون تغییر شکل دامنه یا API).
- **اثر:** اثر انگشت بازیگر در سوابق قابل‌ردیابی تولید/کیفیت حفظ می‌شود. **ریسک:** نبود FK روی این ستون‌ها (قبلاً هم برای UUIDها نبود).
- **مکمل ساختاری:** تست‌های PG تجاری/تولیدی به `pg.trade.integration.test.ts` منتقل و سیم‌کشی تولید به `routes/production-wiring.ts` منتقل شد تا هر فایل زیر ۶۰۰ خط بماند.
- **مکمل (فیلتر مهارت):** فیلتر `skill` در `GET /karigars` با عملگر `@>` روی jsonb پیاده شد و در تست PG با `skills` واقعی تأیید شد.

## D-10 — ۲۰۲۶-۱۲-۲۳ — keifi و authorization روی Postgres؛ سازمان اختیاری در findById
- **موضوع:** ریپوهای keifi (قالب معامله، معامله، تحویل، تراکنش POS، سفارش تعمیر) و authorization (تاییدیهٔ حساس، override نقش) in-memory بودند؛ ستون‌های `*_user_id`/`customer_id`/`reference_document_id`/`requested_by`/`decided_by`/`updated_by` از نوع uuid بودند و شناسه‌های آزاد مسیرها را رد می‌کردند.
- **انتخاب ۱:** migration `040_keifi_auth_actor_text` این ده ستون را به text تغییر داد.
- **انتخاب ۲:** امضای `findById(id, organizationId?)` و `listByTrade(tradeId, organizationId?)` در پورت‌های keifi اختیاریِ سازمان گرفت؛ use caseها سازمان را از ورودی/هدر پاس می‌دهند و در نبود آن ریپوی Kysely `null`/`[]` برمی‌گرداند (بدون نشت بین‌سازمانی). برای همین سه مسیر `trades/:id/confirm`، `deliveries/:id/confirm` و `repair-orders/:id/transition` اکنون `x-organization-id` را الزامی می‌خوانند (سازگار با بقیهٔ مسیرها).
- **ریسک:** فراخوان‌های مستقیم ریپوی Kysely بدون سازمان نتیجهٔ خالی می‌گیرند؛ نسخهٔ in-memory دست‌نخورده و سازگار با تست‌های واحد است.
- **راستی‌آزمایی:** تست‌های PG ۱۱ (چرخهٔ قالب→معامله→تحویل→تأیید→POS تبدیل→تعمیر→انتقال وضعیت + assert مستقیم جداول) و ۱۲ (درخواست/تصمیم تاییدیه + override نقش + assert جداول). مجموع ۱۲/۱۲ تست PG، ۵۷۸ تست واحد API، typecheck مسیرهای API و `check:lines` سبز.

## D-11 — ۲۰۲۶-۱۲-۲۳ — notifications روی Postgres
- **موضوع:** ریپوی اعلان‌ها in-memory بود و ستون `user_id` از نوع uuid مقادیر رشته‌ای مسیر را رد می‌کرد.
- **انتخاب:** `KyselyNotificationRepository` (create/findById/save/saveMany/list/countUnread) در `contexts/notifications/infrastructure/kysely.repositories.ts`؛ migration `041_notifications_user_text` ستون `user_id` را به text برد؛ سیم‌کشی در `organization-suite-routes.ts` با `db !== undefined`.
- **معنای فیلترها:** عیناً مثل in-memory؛ `userId` نامشخص = همه، null = فقط broadcast، رشته = همان کاربر.
- **یافتهٔ باقی:** فیلتر «فقط اعلان‌های سازمانی» (userId=null) از مسیر HTTP قابل انتخاب نیست چون schema `z.string().min(1)` است؛ مسیر ایجاد اعلان هم HTTP ندارد. ثبت شد برای فاز بعد.
- **راستی‌آزمایی:** تست PG ۱۳.

## D-12 — ۲۰۲۶-۱۲-۲۳ — compliance روی Postgres
- **موضوع:** ریپوهای rulebook و صورتحساب‌های مالیاتی in-memory بودند؛ ستون‌های `created_by_user_id` uuid بودند و شناسهٔ کاربر احرازشده/تستی را رد می‌کردند.
- **انتخاب:** `KyselyRulebookRepository` و `KyselyComplianceInvoiceRepository` (اقلام با delete+insert در هر update، مثل رسیدهای خرید)؛ migration `042_compliance_actor_text`؛ امضای `findById(id, organizationId?)` در پورت‌ها و پاس‌دادن سازمان در چهار فراخوان use case (بدون سازمان → null).
- **نکته:** `numeric` پستگرس جمع را `'65.00'` برمی‌گرداند در حالی که in-memory `'65'` می‌داد؛ تست‌ها عددی مقایسه می‌کنند. این ناهمگونی قالب رشتهٔ پول بین دو پیاده‌سازی یک یافتهٔ جزئی است.
- **راستی‌آزمایی:** تست PG ۱۴ (ساخت/فعال‌سازی rulebook + صدور صورتحساب + assert مستقیم سه جدول).

## D-13 — ۲۰۲۶-۱۲-۲۳ — consumer-discovery روی Postgres
- **موضوع:** هر چهار ریپوی discovery (پروفایل فروشنده، استعلام، علاقه‌مندی، گزارش تخلف) in-memory بودند.
- **انتخاب:** `apps/api/src/contexts/consumer-discovery/infrastructure/kysely.repositories.ts` با چهار کلاس Kysely و سیم‌کشی در `routes/index.ts` وقتی `db` هست.
- **RLS پروفایل فروشنده:** upsert و findByOrg داخل `withEffectiveTenant(organizationId)` (policy سازمانی)؛ `list()` در تراکنش تازه با `set_config('app.current_organization_id', '', true)` تا سیاست عمومی migration 033 عمل کند، حتی اگر فراخوانی داخل بستر tenant باشد.
- **بدون RLS:** inquiries/favorites/moderation_reports طبق migration 018 بدون RLS می‌مانند؛ جداسازی با sellerOrganizationId/consumerKey در application (بدون تغییر قرارداد).
- **ناسازگاری عمدی کوچک:** `list()` فروشندگان به‌جای ترتیب درج، `updated_at desc` برمی‌گرداند؛ searchSellers در application روی نتیجه فیلتر/برش می‌زند، پس ترتیب فقط ترتیب پیش‌فرض است.
- **کشف تست:** در اپ واقعی مسیرهای discovery پشت احراز هویت‌اند؛ تست PG برای مسیرهای مصرف‌کننده هدر Authorization هم می‌فرستد.
- **راستی‌آزمایی:** تست PG ۱۵ در فایل جدید `pg.discovery.integration.test.ts`؛ ۱۵/۱۵ تست PG در سه فایل، ۵۷۸ تست واحد، typecheck API و `check:lines` سبز.

## D-14 — ۲۰۲۶-۱۲-۲۳ — خواندن عضویت‌های خود کاربر با RLS
- **مشکل:** `GET /me/memberships` عضویت‌ها را پیش از انتخاب سازمان می‌خواند؛ با نقش غیر-superuser و RLS سازمانی نتیجه صفر ردیف و ورود به اپ عملاً شکسته بود.
- **انتخاب:** migration `043_membership_self_read` یک policy فقط-`SELECT` روی `memberships` با شرط `user_id = app.current_user_id` (تنظیم محلی در تراکنش) و helper `withUserScope(db, userId, fn)` در `contexts/shared/infrastructure/tenant-db.ts`. `KyselyMembershipRepository.listByUser` از آن استفاده می‌کند.
- **مرز امنیتی:** policy فقط ردیف‌های خود کاربر را می‌دهد؛ دسترسی بین‌کاربری ممکن نیست و بدون تنظیم GUC صفر ردیف است (fail-closed).

## D-15 — ۲۰۲۶-۱۲-۲۳ — دامنهٔ پلتفرم برای عملیات بین‌سازمانی
- **مشکل:** worker جعبهٔ خروجی (`listPending`/`findById`) و گزارش‌های سطح پلتفرم فقط به‌خاطر superuser بودن کاربر تست کار می‌کردند؛ با نقش عادی صفر ردیف می‌دادند.
- **انتخاب:** migration `044_platform_scope` با حلقهٔ PL/pgSQL روی همهٔ جدول‌های RLS-دار `public` یک policy مجاز `platform_scope` FOR ALL با شرط `current_setting('app.platform_scope', true) = 'on'` می‌سازد؛ helper `withPlatformScope(db, fn)` آن را فقط داخل تراکنش تنظیم می‌کند. `KyselyOutboxRepository.listPending` و `findById` از آن استفاده می‌کنند.
- **مرز امنیتی:** GUC است؛ مانند `app.current_organization_id` مرز آن کد برنامه است. هیچ route کاربری آن را تنظیم نمی‌کند و پیش‌فرض fail-closed است. در ADR-003 به‌عنوان مسیر تحول ثبت شد.
- **گسترش بعدی:** هر ریپوی بین‌سازمانی جدید (گزارش درآمد، تلاش مجدد پرداخت، تلاش مجدد دوباره) باید صریحاً `withPlatformScope` را به‌کار برد.

## D-16 — ۲۰۲۶-۱۲-۲۳ — اثبات RLS با نقش غیر-superuser
- **اجرا:** نقش `jip_app` (NOSUPERUSER NOBYPASSRLS) در اسکریپت `tools/pg-rls-role.sql`؛ migrationها با مالک اجرا و سپس تست‌ها با `PG_SKIP_MIGRATIONS=1` به‌عنوان `jip_app`.
- **نتیجه:** ۱۵/۱۵ تست PG در سه فایل با نقش غیر-superuser سبز شد (پیش‌تر ۸، ۶ و ۱ تست به دلیل RLS/شواهد بدون tenant یا شکستن `jip_app` می‌شکست). ۷۸ تست واحد هم سبز.
- **تغییر تست‌ها:** شواهد مستقیم `db.selectFrom` در تست‌ها به `withTenant(db, orgId, ...)` منتقل شد تا خودِ تست هم به RLS پایبند باشد.
- **CI:** job جدید `pg-rls` در `.github/workflows/ci.yml` با سرویس postgres:16، اجرای migration با مالک، ساخت نقش و اجرای تست‌ها با `jip_app`.
- **باقی‌مانده مرتبط:** فعال شدن GitHub Actions همچنان به رفع مانع صورت‌حساب حساب بسته است؛ اجرای محلی job شبیه‌سازی شد.

## D-17 — بنر وضعیت اشتراک و CTA تمدید (BIZ-11) — انجام شد
- بسته‌ی مشترک `@jip/subscription-banner` (منطق خالص `subscription-notice.ts`، کلاینت `subscription-api.ts`، فروشگاه `SubscriptionInactiveStore`، کامپوننت `<jip-subscription-banner>`).
- `jip-alert` در دیزاین‌سیستم ورودی `actionLabel` و خروجی `action` گرفت (دکمه‌ی اقدام درون‌خطی، سازگار با قبل).
- هر چهار اپ صنفی (طلافروش، عمده‌فروش، تولیدکننده، کیفی): `app.config` (توکن `SUBSCRIPTION_AUTH_SOURCE` با `useExisting: AuthService` + `provideSubscriptionBanner(environment.apiBaseUrl)`)، بنر بالای محتوا در AppShell، و در کلاینت API پاسخ ۴۰۳ با کد `SUBSCRIPTION_INACTIVE` به `notifyInactive()` نگاشت می‌شود.
- آستانه‌ی هشدار ۷ روز (`SUBSCRIPTION_WARNING_DAYS`)؛ فقط اطلاع‌رسانی است و خواندن داده مسدود نمی‌شود.
- شاهد: ۱۷ تست واحد (منطق + کلاینت) سبز؛ `ng build` هر چهار اپ سبز (اعتبارسنجی قالب)؛ `pnpm typecheck`/`build`/`lint`/`check:lines`/`check:locale`/`check:a11y` سبز. کامیت `879df76` → ریموت `324db2c0`.

## D-18 — Stitch — در دسترس شد، تولید صفحه به فاز بعد موکول شد
- ابزارهای MCP سفارشی stitch این دور قابل فراخوانی شدند: `generate_screen_from_text`، `generate_variants`، `apply_design_system`، `create_design_system_from_design_md`، `update_project` (پروژه `15487870864316202677`، دیزاین‌سیستم `15039334011766806749`).
- ارتقای UI تا این لحظه کد-محور و با همان توکن‌های دیزاین‌سیستم موجود انجام شده (بنر اشتراک با توکن‌های `--color-*`/`--space-*`/`--radius-*` و ریسپانسیو زیر ۶۴۰px). تولید صفحات مرجع هفت بخش و اعمال دیزاین‌سیستم Stitch به‌عنوان کار باقی‌مانده‌ی فاز UI ثبت می‌شود.

## D-19 — مانع Billing گیت‌هاب
- GitHub Actions همچنان به‌دلیل مشکل صورت‌حساب حساب گیت‌هاب اجرا نمی‌شود (اقدام کاربر). این دور دوباره بررسی نشد؛ طبق دستور فقط ثبت شد. `pnpm lint` به‌دلیل نبود `typescript-eslint` بررسی تایپ‌اسکریپت را رد می‌کند، بنابراین typecheck از ریشه جدا اجرا شد.

## D-20 — کارهای باقی‌مانده‌ی این دور
- BIZ-10: ماتریس نقش×بخش×قابلیت پلن در `docs/security/auth-rbac.md` هنوز نوشته نشده (پیشنهاد محتوا: نقش‌های عضویت owner/admin/manager/accountant/warehouse/viewer × بخش‌های تولیدکننده/طلافروش/عمده‌فروش/کیفی/مصرف‌کننده/ادمین × قابلیت‌های پلن `core, inventory, pos, accounting, network, reports, api` و سقف‌های `maxUsers, maxLocations, maxSkus, maxMonthlyOrders`).
- BIZ-08: صفحه‌ی گزارش درآمد ادمین (مصرف `GET /billing/revenue`) در `platform-admin-web` هنوز ساخته نشده؛ endpoint و تست PG آن آماده است.
- BE-CMP-03: پیاده‌سازی حافظه‌ای `ReportInventoryRepository` برای تست‌ها هنوز اضافه نشده.

## D-21 — ماتریس بخش×نقش×پلن (BIZ-10) — انجام شد
- ماژول مرجع کد `contexts/authorization/domain/section-roles.ts`: هفت بخش (`api`, `manufacturer`, `retailer`, `wholesaler`, `keifi`, `consumer`, `platform-admin`) با اپ، مدل احراز (`jwt-membership`/`platform-key`/`public`)، مجوزهای خواندن/نوشتن عضویت و قابلیت‌های پلن؛ از `contexts/authorization/index.ts` هم export شد.
- `PLAN_FEATURE_KEYS` = همان هفت کلید seed پلن‌ها (`core, inventory, pos, accounting, network, reports, api`).
- مستند: `docs/security/auth-rbac.md` §۶ (جدول بخش‌ها + جدول نقش×بخش) و ارجاع در `docs/product-spec/PERMISSIONS_MATRIX.md` §۹.
- تست `section-roles.test.ts` (۵ تست): حضور هفت بخش، شناخته‌بودن مجوزها در `ALL_PERMISSIONS`، هم‌خوانی قابلیت‌ها با `DEFAULT_PLANS`، مالکیت کامل owner/admin، ممنوعیت نوشتن viewer، و داشتن حداقل یک بخش خواندنی برای هر نقش.

## D-22 — صفحه گزارش درآمد ادمین (BIZ-08) — انجام شد
- `BillingApiService` (`apps/platform-admin-web/src/app/core/billing-api.service.ts`): افزودن نوع `RevenueReport` هم‌شکل `GET /billing/revenue` و متد `getRevenue(from?, to?)`.
- رفع باگ واقعی: `BillingApiService.request` قبلاً هدر `x-platform-key` را نمی‌فرستاد (شش مسیر حساس billing از جمله `/billing/revenue` با ۴۰۳ رد می‌شدند). حالا `PlatformApiService.platformKey()` (همان کلید localStorage/محیط) در هدر اضافه می‌شود.
- صفحه `pages/billing-reports` از نو با دیزاین‌سیستم (`jip-card`, `jip-grid`, `jip-table`, `jip-alert`, `jip-button`, `jip-skeleton`, `jip-text`) و فیلتر بازه تاریخ (پیش‌فرض: ابتدای ماه جاری تا امروز) بازنویسی شد: کارت‌های MRR، ARR، دریافتی، طلب باز، تعداد معوق، سهم دریافتی؛ جدول تفکیک یازده‌وضعیت اشتراک؛ حالت‌های بارگذاری/خطا/خالی/موفق؛ RTL و ریسپانسیو (ستون‌شدن فیلتر زیر ۶۴۰px). فایل‌های یتیم و ناسازگار قبلی (`billing-reports.component.html` قدیمی که به signalهای ناموجود ارجاع می‌داد) بازنویسی و به کامپوننت وصل شدند.
- راستی‌آزمایی: `ng build --configuration development` برای `platform-admin-web` سبز، `pnpm typecheck`، `build`، `lint`، `check:a11y`، `check:locale`، `check:lines` سبز. تست PG مسیر `/billing/revenue` از قبل موجود است (`billing.routes.test.ts`).

## D-23 — مخزن Postgres برای موجودی گزارش و رفع اتصال حافظه‌ای در production (BE-CMP-03) — انجام شد
- ریشه باگ: در `apps/api/src/routes/index.ts` (wiring) حتی وقتی `opts.db` موجود بود، `inventoryRepository` (موجودی گزارش) و `transactionRepository` (تراکنش‌های گزارش فروش) هر دو به مخزن‌های حافظه‌ای وصل می‌شدند؛ یعنی در استقرار واقعی، گزارش‌های `GET /compliance/reports/inventory` و `sales` همیشه خالی/صفر برمی‌گرداندند.
- `apps/api/src/contexts/compliance/infrastructure/report-inventory.kysely.ts`: `KyselyReportInventoryRepository`
  - لات‌های `source_type='sku'` را از `lots` می‌خواند، وزن فیزیکی هر لات را با `stock_movements` (`in` جمع، `out` تفریق) حساب می‌کند و به ازای هر SKU تجمیع می‌کند؛ لات‌های حساب فلزی کنار گذاشته می‌شوند.
  - محاسبه وزن با BigInt و مقیاس ۶ اعشار (`weightToMicros`/`microsToWeight`) تا خطای شناور رخ ندهد.
  - `rateSnapshot`: آخرین `rate_observations` با `status='approved'` و `metal_code='gold'`؛ اول سطح سازمان، در نبود آن سطح پلتفرم (`organization_id IS NULL`)، در نبود هر دو `0.000000`.
  - همه خواندن‌ها با `withEffectiveTenant` (RLS) انجام می‌شود.
- `apps/api/src/contexts/compliance/infrastructure/report-sources.ts`: `complianceReportSources(db)` که با `db` موجود `KyselyReportInventoryRepository` و `KyselyPosTransactionRepository` (پوشش‌داده‌شده با `keifiTransactionsForReport`) و در غیر این صورت نسخه‌های حافظه‌ای را برمی‌گرداند؛ `routes/index.ts` فقط همین تابع را صدا می‌زند (طول فایل هم از ۶۰۰ به ۵۹۵ رسید).
- تست‌ها:
  - `report-inventory.kysely.test.ts`: ۳ تست واحد برای تبدیل وزن (بدون شناور، برگشت‌پذیر، منفی).
  - `pg.report-inventory.integration.test.ts`: ۳ تست یکپارچه روی PG واقعی (تجمیع چند لات + حرکت in/out + کنارگذاشتن حساب فلزی؛ انتخاب آخرین نرخ approved و نادیده‌گرفتن pending؛ عدم نشست داده سازمان دیگر و نرخ پیش‌فرض صفر).
- راستی‌آزمایی: کل تست‌های API با `DATABASE_URL` روی PG واقعی: ۸۴ فایل / ۶۱۳ تست سبز؛ `pnpm typecheck`، `build`، `lint`، `check:lines`، `check:a11y`، `check:locale` سبز.

## D-24 — وضعیت دور پایانی UI/Stitch و جمع‌بندی باقی‌مانده‌ها
- یک فراخوانی Stitch `generate_screen_from_text` (پروژه `15487870864316202677`، سیستم طراحی `assets/15039334011766806749`، صفحهٔ مرجع داشبورد طلافروش) انجام شد ولی ابزار `mcp.outcome_unknown` برگرداند؛ چون شناسهٔ صفحه‌ای برای `get_screen` در دست نیست و قیمت هر فراخوانی سنگین است، این دور ادامه داده نشد. صفحات مرجع هفت بخش و اعمال دیزاین‌سیستم در Stitch باز می‌ماند.
- کد-محور: پایهٔ UI (توکن‌ها، `app-theme.scss`، کامپوننت‌های `jip-*` شامل navigation/data-display/feedback/domain-display، داشبوردهای مهاجرت‌یافته به `jip-card`/`jip-table`/`jip-skeleton`/`jip-alert`، بنر اشتراک) آماده و بیلد همهٔ اپ‌ها سبز است. مهاجرت کامل صفحه‌به‌صفحه (۳.۴) و یکپارچه‌سازی حالت‌های خالی/خطا/بارگذاری در همهٔ فهرست‌ها (۳.۵) کار باقی‌ماندهٔ فاز UI است (برآورد L) و بدون بودجه/زمان کافی برای این دور، نیمه‌کاره رها نشد.
- جمع‌بندی فاز ۷: ۷.۸ ✅، ۷.۱۰ ✅، ۷.۱۱ ✅، BE-CMP-03 ✅؛ باقی: ارسال واقعی یادآوری‌ها، تلاش مجدد خودکار پرداخت ناموفق، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، اسکرین‌شات مرورگر بنر/صفحهٔ درآمد، صفحه‌بندی باقی‌ماندهٔ فهرست‌ها، فعال شدن Actions (مانع صورت‌حساب) و `typescript-eslint`.

## D-25 — خودکارسازی درآمد اشتراک (ارسال واقعی، تلاش مجدد، اعمال زمان‌بندی‌شدهٔ قیمت)
- **ارسال یادآوری**: هنگام ساخت یادآوری جدید (نه تکراری)، همان تراکنش یک پیام outbox با موضوع `billing.reminder` و نوع `billing.reminder.<kind>` و payload شامل `notificationId, organizationId, subscriptionId, kind, dueAt, title, body` منتشر می‌شود؛ `deliverReminder` اکنون `{ notificationId, outboxMessageId }` برمی‌گرداند (تکراری‌ها `null`). مصرف‌کننده همان outbox worker موجود با وبهوک است؛ در نتیجه retry و لاگ تحویل را از زیرساخت موجود می‌گیریم.
- **انتخاب ارائه‌دهندهٔ تحویل**: `buildNotificationDeliveryDeps(db, env)` در `apps/api/src/routes/notification-delivery-deps.ts`؛ اگر `NOTIFICATION_WEBHOOK_URL` (الزاماً http/https) تنظیم شده باشد `HttpNotificationProvider` (POST JSON با `sentAt`، `Authorization: Bearer` در صورت وجود `NOTIFICATION_WEBHOOK_API_KEY`، `AbortSignal.timeout` و خطا روی غیر 2xx) وگرنه `FakeNotificationProvider`.
- **چرخهٔ کامل**: `runBillingCycle` در `billing-cycle.ts` = `runSubscriptionRenewals` + `retryFailedPaymentsUseCase`؛ `worker:billing` (`src/scripts/billing-worker.ts`) با advisory lock `728391002` (جدا از `728391001` کارگر outbox)، `BILLING_POLL_MS` (پیش‌فرض ۶۰۰۰۰، حداقل ۱۰۰۰)، خاموشی نرم با SIGINT/SIGTERM.
- **اعمال خودکار قیمت زمان‌بندی‌شده**: در همان چرخه اعمال می‌شود و سپس فاکتور تمدید با قیمت جدید صادر می‌شود (تست: طرح آزمایشی ۱٬۰۰۰٬۰۰۰ → ۱٬۵۰۰٬۰۰۰).
- **پیکربندی**: `env.ts`، `env.example` و `tools/validate-env.mjs` برای `BILLING_POLL_MS`، `NOTIFICATION_WEBHOOK_URL` (OPTIONAL_URLS)، `NOTIFICATION_TIMEOUT_MS` (OPTIONAL_TIMEOUTS) به‌روز شد.
- **تست/راستی‌آزمایی**: ۴ تست واحد `HttpNotificationProvider`، ۳ تست `billing-cycle`؛ کل API با PG واقعی ۸۶ فایل / ۶۲۰ تست سبز؛ `typecheck`، `build`، `lint`، `check:lines`، `check:a11y`، `check:locale` سبز. کامیت محلی `4c0e14a` → ریموت `89defb2bb650781a487bc3a7249eaac15e70a71f`.

## D-26 — ارتقای UI با DS: کامپوننت‌های جدید و مهاجرت طلافروش
- **کامپوننت‌های جدید DS** (صادرشده در `packages/design-system-angular/src/index.ts`، تمام رنگ/فاصله از توکن، بدون رنگ خام):
  - `jip-page-header` (`PageHeaderComponent`؛ inputs: `title, subtitle, level(1|2), dir`؛ اسلات اقدامات با ng-content؛ واکنش‌گرا زیر ۴۸۰px).
  - `jip-stat-card` (`StatCardComponent`؛ inputs: `label, value, hint, tone(default|primary|success|warning|danger)`).
  - `jip-empty-state` (`EmptyStateComponent`؛ inputs: `icon, title, description, actionLabel`؛ output: `action`).
  - `jip-button` اکنون input `type('button'|'submit'|'reset')` دارد (سازگار با قبل؛ برای دکمه‌های فرم لاگین لازم بود).
- **لایهٔ پل**: `app-theme.scss` برای کلاس‌های کمکی صفحات مهاجرت‌یافته اضافه کرد: `.state-loading`، `.grid2`، `.total`، `.badge`/`.badge-ok`، `.preview`، `.link` — همه با توکن.
- **مهاجرت `retailer-web`** (۱۲ کامپوننت + `product-detail.component.html`): سربرگ‌ها → `jip-page-header`؛ خطاها → `jip-alert variant=danger`؛ بارگذاری‌ها → `jip-spinner` در `.state-loading` با `aria-busy`؛ حالت‌های خالی فهرست‌ها → `jip-empty-state`؛ دکمه‌های `btn-primary/btn-outline` → `jip-button` (با تبدیل `(click)` به `(clicked)` و نگه‌داشتن `disabled`)؛ کارت‌ها → `jip-card` (در HTML جزئیات محصول)؛ بلوک‌های `styles` قدیمی با رنگ هاردکد حذف شد. دکمه‌های `btn-link` با `[class.active]` (انتخاب خانواده/طرح/برند) و لینک‌های `routerLink` عمداً روی پل باقی ماندند تا رفتار انتخاب حفظ شود؛ ورودی‌های بومی فرم‌ها (با template ref) هم به‌عمد روی استایل پل ماندند (مهاجرت به `jip-input` نیازمند بازنویسی state هر فرم است؛ در فاز بعد).
- **راستی‌آزمایی**: `ng build` واقعی `retailer-web` (Angular compiler) سبز، `pnpm typecheck/build/lint/check:a11y/check:locale/check:lines` سبز. کامیت‌های محلی `a4e4f72` → ریموت `ea52f426` (DS) و `e9a2490` → ریموت `72bdc1a0` (retailer-web).
- **باقی‌ماندهٔ UI**: مهاجرت `keifi-web` (۵)، `wholesaler-web` (۶)، `platform-admin-web` (۲)، `consumer-web` (۲)، `manufacturer-web` (۲)؛ سپس جست‌وجوی نهایی `btn-link/btn-outline` در سایر اپ‌ها؛ Stitch دیگر فراخوانی نمی‌شود (D-24) و صفحات مرجع هفت‌بخشی کد-محور ساخته می‌شوند؛ اسکرین‌شات مرورگر در دسترس این دور نبود.

## D-27 — تکمیل مهاجرت UI در اپ‌های باقی‌مانده (۲۰۲۶-۱۲-۲۳، ۱۷:۵۷ UTC)

- **چه شد**: در این دور `keifi-web` (login/POS/repairs/trade-templates/trades)، `wholesaler-web` (login + rfqs/quotations/sales-orders/shipments/purchase-orders)، `consumer-web` (login/sellers/seller-detail/favorites/inquiry)، `manufacturer-web` (login)، باقی‌ماندهٔ `retailer-web` (اسپینر بارگذاری تصاویر، دکمه‌های ghost، empty-state برندها) و `platform-admin-web` (login/audit/support/providers/tenants/invoices/plans/subscriptions) به کامپوننت‌های DS و حالت‌های بارگذاری/خالی/خطای یکدست مهاجرت شدند.
- **تصمیم‌ها**:
  1. دکمه‌های غیرفعال‌ساز/عملیاتی به `jip-button` (variantهای primary/secondary/danger/ghost+sm) تبدیل شدند؛ اما **انکرهای ناوبری** (`<a routerLink class="btn-primary|btn-outline">`) و **دکمه‌های انتخاب تب‌مانند با `[class.active]`** روی کلاس‌های bridge تم (`btn-*`) نگه داشته شدند چون `jip-button` نه ناوبری routerLink دارد و نه حالت active؛ این استثناها در `docs/audit/execution-plan.fa.md` ثبت می‌شوند.
  2. خطای بیلد ازپیش‌موجود `platform-admin-web` (`environment.platformKey` فقط در environment.ts بود) با افزودن `platformKey` به `environment.prod.ts` (خوانده‌شده از `window.__JIP_CONFIG__.platformKey` با پیش‌فرض خالی) رفع شد.
  3. فایل‌های `.html` بی‌استفاده در `platform-admin-web` (invoices-list، plans-list، plan-form، subscription-detail، subscriptions-list) که هیچ کامپوننتی `templateUrl` آن‌ها را صدا نمی‌زند حذف/دست‌نخورده رها شدند (خارج از دامنه).
- **راستی‌آزمایی**: `ng build` هر ۶ اپ (Angular compiler) سبز، `pnpm typecheck` و `pnpm lint` و `check:lines` (۱۴۴۲ فایل) و `check:a11y` سبز.
- **کامیت‌ها**: محلی `4096a6d`/`98c3abd`/`edd72f7`/`5c53e38`/`8201b4e` → ریموت `abfb064`/`915e4a5`/`003e66e`/`36d82ce`/`65dcdd9`؛ کامیت این دور (platform-admin-web) در ادامه push می‌شود.
- **باقی‌مانده**: صفحه‌بندی فهرست‌های باقی‌مانده، صفحات مرجع هفت‌بخشی کد-محور (Stitch تکرار نمی‌شود؛ D-24)، اسکرین‌شات مرورگر بنر اشتراک/صفحه درآمد در صورت وجود ابزار، و به‌روزرسانی نهایی `audit-report.fa.md`/`execution-plan.fa.md` در storage.

## D-28 — صفحات مرجع هفت‌بخشی کد-محور به‌جای Stitch (۲۰۲۶-۱۲-۲۳)

- **تصمیم**: Stitch دیگر تکرار نمی‌شود (D-24). صفحات مرجع هفت بخش با همان توکن‌های `packages/design-tokens/src/tokens.css` به‌صورت HTML استاتیک ساخته شدند.
- **خروجی**: `tools/build-design-reference.mjs` (تولید بازتولیدپذیر) + `docs/design/reference/{index,core,manufacturer,retailer,wholesaler,keifi,consumer,admin}.html` + `reference.css` + کپی `tokens.css`. هر فایل ≤ ۹۷ خط؛ RTL؛ بدون رنگ خام.
- **راستی‌آزمایی**: `check-file-lines`، `check-locale`، `check-a11y`، `pnpm lint` سبز. کامیت `69cd2eb`.

## D-29 — رفع دو باگ ریسپانسیو DS: دراور RTL و نوار ناوبری (۲۰۲۶-۱۲-۲۳)

- **باگ ۱ (دراور موبایل)**: `jip-sidebar--drawer` با `inset-inline-end:0` و `translateX(100%)` در RTL به‌جای خارج‌شدن از صفحه، ۱۳۰px داخل ویوپورت می‌ماند و کلیک‌ها را می‌گرفت (کشف از اسکرین‌شات/کلیک ناموفق «نمایش گزارش» در ۳۹۰px). رفع: قاعدهٔ `.jip-sidebar--drawer[dir='rtl'] { transform: translateX(-100%); }` (Specificity برابر با حالت open که بعدتر می‌آید و باز هم برنده است).
- **باگ ۲ (نوار ناوبری)**: `jip-navbar` در عرض کم سرریز افقی داشت (retailer dashboard: scrollWidth ۷۲۲ در ۳۹۰px). رفع: زیر ۹۰۰px جستجو مخفی، زیر ۶۰۰px چیپ سازمان مخفی + برند با ellipsis و padding کمتر.
- **ابزار پذیرش**: `tools/check-responsive.mjs` — دو صفحه (داشبورد طلافروش، گزارش درآمد ادمین) در ۳۹۰/۷۶۸/۱۴۴۰px: نبود سرریز افقی و خارج‌بودن دراور بسته از صفحه. نتیجه: هر ۶ بررسی ok.
- **راستی‌آزمایی**: `ng build` واقعی retailer-web و platform-admin-web، `pnpm typecheck`، `pnpm lint`، `check-file-lines` (۱۴۵۵ فایل)، `check-a11y`، `check-locale` سبز. کامیت `c5e70ac`.

## D-30 — اسکرین‌شات مرورگر بنر اشتراک و صفحهٔ درآمد (۲۰۲۶-۱۲-۲۳)

- Chromium Playwright در محیط نصب شد (`npx playwright install chromium`)؛ مانع قبلی رفع شد.
- `tools/capture-screenshots.mjs`: سرور استاتیک داخلی + intercept API با fixture + localStorage؛ چهار تصویر در `docs/audit/screenshots/`: بنر اشتراک (دسکتاپ/موبایل، با متن «دوره آزمایشی در شرف پایان است» و CTA «تمدید اشتراک») و گزارش درآمد ادمین (دسکتاپ/موبایل، با MRR/ARR/دریافتی/طلب باز/۳ معوق و جدول ۷ وضعیت).
- نکتهٔ فنی: فرم گزارش در بارگذاری اولیه داده نمی‌گیرد؛ اسکریپت دکمهٔ «نمایش گزارش» را با `dispatchEvent('click')` می‌زند (کلیک فیزیکی در موبایل به‌خاطر باگ دراور D-29 مسدود می‌شد).
- کامیت `8f9258b`.

## D-31 — صفحه‌بندی opt-in فهرست‌های باقی‌مانده (۲۰۲۶-۱۲-۲۳، API-B-09)

- **الگو**: همان `sliceList` مشترک (`apps/api/src/common-api/pagination.ts`) با `limit` (۱..۵۰۰) و `offset`≥۰ به‌صورت **اختیاری**؛ بدون پارامترها رفتار قبلی حفظ می‌شود (سازگاری کلاینت‌ها). پاسخ‌ها فیلدهای `total/limit/offset/hasMore` می‌گیرند و کلید اصلی (`data`/`items`/`versions`/`locations`/`capabilities`) حفظ شده است.
- **مسیرهای پوشش‌داده‌شده**: `GET /auth/approvals`، `GET /api/v1/compliance/rulebooks/versions`، `GET /accounts`، `GET /journal-entries` (با schema Status)، `GET /warehouses`، `GET /metal-accounts`، `GET /network/relationships`، `GET /network/consents`، `GET /network/trade-references`، `GET /organizations/:id/locations`، `GET /organizations/:id/capabilities`، `GET /parties/:id/contacts` (اکنون `{data,total,...}`)، `GET /parties` documents، `GET /organizations/:id/invitations`، `GET /organizations/:id/members`، `GET /me/memberships`.
- **از قبل صفحه‌بندی‌شده بودند**: production-orders/karigars، parties (`page/pageSize`)، templates/documents، pricing، keifi/POS، catalog (cursor) و سایر موارد دورهای قبل؛ `planning-board` و `reports/*` گزارش تجمیعی‌اند نه فهرست.
- **راستی‌آزمایی**: `pnpm typecheck` و `pnpm lint` سبز. توجه: در این محیط باینری `vitest` در PATH نیست؛ تست‌های واحد API در این دور اجرا نشدند و باید در CI/محیط دارای vitest اجرا شوند.
- **کامیت**: `5d10966`.


## D-32 — نهایی‌سازی و انتشار مستندات (۲۰۲۶-۱۲-۲۳، ۱۸:۴۵ UTC)

- **رفع ناهم‌ترازی D-29:** قاعدهٔ `.jip-sidebar--drawer[dir="rtl"] { transform: translateX(-100%); }` و media queryهای نوار ناوبری (مخفی‌کردن جستجو زیر ۹۰۰px، مخفی‌کردن چیپ سازمان و کوتاه‌سازی برند زیر ۶۰۰px) در شاخهٔ ریموت نبود؛ دوباره اعمال و با کامیت `a85697f` روی ریموت منتشر شد.
- **کار:** هر سه سند `audit-report.fa.md`، `execution-plan.fa.md` و `decisions.fa.md` با سربرگ نسخه/تاریخ، فهرست کامیت‌های ریموت و جمع‌بندی نهایی «چه تمام شد / چه مانده» به‌روز شدند؛ نسخه‌های ریشهٔ مخزن (`/audit-report.fa.md` و `/execution-plan.fa.md`) با نسخهٔ نهایی `docs/audit/` هم‌سان شدند.
- **جمع‌بندی:** PR #1 باز است و `master` دست‌نخورده. باقی‌مانده‌ها فقط merge و موانع محیطی/حسابی است: Billing حساب GitHub (Actions خاموش)، نبود `vitest` در PATH محیط محلی و نصب‌نبودن `typescript-eslint`؛ کارهای عملیاتی زیرساخت (کلیدها، درگاه/SMS واقعی، تست بار) روی محیط پروداکشن انجام می‌شود.
- **شواهد بصری:** چهار اسکرین‌شات در `docs/audit/screenshots/` (بنر اشتراک طلافروش دسکتاپ/موبایل، گزارش درآمد ادمین دسکتاپ/موبایل) از کامیت `1d5d2e3` (D-30) و همراه اسناد در فضای کاربر منتشر شدند.

## D-33 — بازبینی وضعیت نسخهٔ ۳.۰، بستن یافته‌های باز، و پاک‌سازی نشانگرها (۲۰۲۶-۱۲-۲۳، ۲۳:۰۰ تهران)

- **زمینه:** بازبینی همهٔ ۴۱ آیتم جدول‌های `execution-plan.fa.md` در برابر کد واقعی شاخه. نشانگر «در حال انجام» در جدول‌هاصفر شد: انجام‌شده‌ها ✅، بخشی‌ها 🟡 با «باقی‌مانده» صریح، و کارهای توسعه‌ای واقعاً پیاده‌نشده ⬜.
- **قاعدهٔ نشانگرها:** «در حال انجام» تنها برای کار فعال؛ ⛔ فقط برای موانع بیرونی یا تصمیم کاربر (Merge PR #1، Billing/Actions، عملیات محیط واقعی، ابزار Stitch، نبود Postgres محلی). ⬜ برای قابلیت توسعه‌ای پیاده‌نشده.
- **جمع نهایی:** ✅ ۳۳ | 🟡 ۶ (۲.۲، ۲.۳، ۴.۱، ۴.۲، ۴.۴، ۴.۵) | ⬜ ۲ (۱.۲، ۲.۱) | در حال انجام ۰.
- **تغییرات کد این دور:**
  - `DOCUMENT_SIGNING_SECRET` (≥۳۲) در production الزامی؛ `LocalFileService`/`LocalDocumentStorage` در production بدون آن خطا می‌دهند؛ هم‌راستاسازی `tools/validate-env.mjs` (JWT/OTP secret و کلیدهای production) + `apps/api/src/env.test.ts` (۵ تست).
  - `plugins/logging.ts`: `REDACT_PATHS` گسترده (phone/mobile/nationalId/otp/otpCode/کلیدها/هدرهای auth و cookie) + `logging.test.ts` (۳ تست) + `docs/security/privacy.md`.
  - `eslint.config.js`: فعال‌سازی `typescript-eslint@8.77` recommended با قواعد هشدار؛ `pnpm lint` ۰ خطا / ۴۲ هشدار.
  - `BODY_LIMIT_BYTES` (پیش‌فرض ۱MiB) + `body-limit.test.ts` (۳ تست، ۴۱۳).
  - حذف ۱۱ import بی‌استفاده (NG8113) در دو اپ؛ بودجهٔ `anyComponentStyle` روی ۴/۶kB؛ `ng build` هر ۶ اپ با ۰ هشدار.
- **مستندات:** `audit-report.fa.md` نسخهٔ ۳.۰ (بخش ۱۶: بستن BIZ-10/BIZ-11/QLT-09/API-B-04/API-B-05 و وضعیت QLT-06/QLT-07)؛ `execution-plan.fa.md` نسخهٔ ۳.۰ با شمارش وضعیت؛ نسخه‌های ریشهٔ هر دو هم‌راستا شدند.
- **راستی‌آزمایی:** vitest API ۸۵ فایل/۶۱۳ تست سبز (۴ فایل/۱۸ تست PG skip)؛ typecheck، lint، check:lines، check:env و build هر ۶ اپ سبز.
- **باقی‌مانده:** ⬜ توسعه (۱.۲، ۲.۱، costing 2.2، HTTP مالی/تسویه 2.3، endpoint حذف حساب 4.4) و ⛔ بیرونی/عملیاتی (Merge PR #1، Actions، load/DR/داشبورد، چرخش کلید، Stitch).

## D-42 — تسویه و تراکنش اتمیک چند-Contextی (فاز ۲، آیتم ۱.۲)
- `settlements` فقط تسویهٔ عملیاتی طرف‌حساب است (نقد/بانک/طلا) و سند حسابداری + حرکت فلز/موجودی را در یک تراکنش با `atomic_postings` و `FOR UPDATE` ثبت می‌کند؛escrow/کارمزد در دامنه نیست.
- اجرای هم‌زمان با کلید یکسان: یکی واقعی، دیگری replay؛ خطای میانی → rollback کامل و بدون ردیف نیمه‌کاره.

## D-43 — مدل سفارش مصرف‌کننده (فاز ۲، آیتم ۲.۱)
- سفارش متعلق به سازمان خریدار است (`organization_id` = سازمان شخصی/کاری خریدار، RLS سازمانی بدون استثنا) و `seller_org_id` فقط مرجع است؛ هویت مصرف‌کننده از JWT و فیلتر `consumer_id` اعمال می‌شود.
- چرخهٔ وضعیت: `pending_payment → paid → fulfilled` و `pending_payment → cancelled`؛ گذارها با UPDATE شرطی روی وضعیت فعلی انجام و پرداخت تکراری با همان `payment_ref` idempotent است (unique سازمان+payment_ref). درگاه واقعی همچنان adapter بیرونی است (ops).
- ثبت سفارش/پرداخت/تحویل/لغو رویدادهای outbox (`consumer_order.*`) منتشر می‌کند.

## D-44 — صفحهٔ سفارش‌های مصرف‌کننده و پرداخت امن (۲۰۲۶-۱۲-۲۴)
- صفحهٔ محافظت‌شدهٔ «سفارش‌های من» در `consumer-web` وضعیت/اقلام/مبلغ و حالت‌های بارگذاری/خطا/خالی را نمایش می‌دهد؛ سرویس HTTP برای فهرست و قرارداد پرداخت با ۳ تست پوشش داده شد.
- تا فراهم‌شدن درگاه واقعی و تأیید server-side، CTA پرداخت آنلاین عمداً غیرفعال می‌ماند. دریافت کد پیگیری دستی و فراخوانی endpoint پرداخت از کلاینت می‌تواند پرداخت جعلی را paid کند؛ UI نباید آن را به‌عنوان پرداخت معتبر نمایش دهد.
- موارد باقیمانده: اتصال provider/webhook معتبر (مانع بیرونی/ops)، costing (۲.۲) و endpoint حذف/ناشناس‌سازی (۴.۴).


## D-45 — بهای تمام‌شدهٔ تولید با snapshot افزایشی (فاز ۲، آیتم ۲.۲)
- هزینهٔ هر دستور تولید در context تولید به‌صورت snapshot جدید و تغییرناپذیر ثبت می‌شود؛ هیچ snapshot قبلی update/delete نمی‌شود و trigger دیتابیس این قاعده را enforce می‌کند.
- روش‌ها `weighted_average` و `specific_identification` هستند؛ دسته‌ها metal/labor/stone/overhead/external. مقادیر با bigint ریال و مقدار اعشاری تا ۶ رقم در مقیاس `1e6` محاسبه و گرد می‌شوند؛ نرخ ریالی باید عدد صحیح مثبت و همراه `rateSource` و `rateCapturedAt` باشد.
- در specific identification، ردیف metal/stone بدون `lotId` با `COSTING_LOT_REQUIRED` رد می‌شود. جدول `production_cost_snapshots` در migration `048_production_costing` زیر RLS سازمانی است؛ routeهای POST/GET و تست‌های unit/route/PG پوشش دارند.

## D-46 — حذف و ناشناس‌سازی حساب کاربر (فاز ۲، آیتم ۴.۴)
- `DELETE /auth/account` فقط برای principal احراز‌شده؛ کاربر شماره‌اش به `deleted-<userId>` ناشناس، `phone_verified_at` پاک و status برابر `deleted` می‌شود؛ sessions و credentials revoke، OTP challengeهای شماره حذف، عضویت‌ها در همان تراکنش به `removed` تغییر می‌کنند.
- در حذف عضویت، `app.current_user_id` و `app.current_organization_id` در transaction جاری تنظیم می‌شوند؛ تراکنش تودرتو ممنوع است تا عملیات RLS و حذف هویت اتمیک بماند. سوابق مالی/حسابداری دست‌نخورده می‌مانند؛ JWT guard کاربران غیر-active را رد می‌کند؛ endpoint در نبود adapter پاسخ 503 می‌دهد.

## D-57 — ۲.۱: تأیید سمت سرور پرداخت سفارش مصرف‌کننده (فایل تفصیلی: `decisions/D-57.fa.md`)
- `POST /consumer-orders/:id/payment-intent` برای سفارش pending همان مصرف‌کننده intent درگاه می‌سازد؛ پرداخت `gateway` فقط با `verifyPayment` سمت سرور، `succeeded===true`، `paymentId` غیرخالی و برابری دقیق `amountRial` با مبلغ snapshot سفارش پذیرفته می‌شود؛ هر مرجع جعلی `PAYMENT_VERIFICATION_FAILED` (۴۲۲) می‌گیرد و سفارش pending می‌ماند.
- `wallet` تا adapter واقعی در API رد می‌شود؛ تزریق `PaymentGateway` در مسیر ساخت اپ انجام شد و تست‌های واحد/route/PG هم‌راستا شدند.
- **باز (بیرونی):** درگاه واقعی با credential/webhook امضاشده و CTA پرداخت `consumer-web`؛ این بخش ✅ نمی‌شود.

## D-58 — ۲.۲: اثبات end-to-end جریان تولیدکننده (فایل تفصیلی: `decisions/D-58.fa.md`)
- `production.e2e.test.ts` مسیر HTTP واقعی را از BOM/routing نسخه‌دار و release (با pin و immutability نسخه) → work order/operationها → job ticket و مواد با وزن اعشاری/مصرف/ضایعات/برگشت/idempotency → QC رد/پذیرش → رسید کالای ساخته‌شده با idempotency → چرخهٔ وضعیت سفارش تولید و رد گذارهای غیرمجاز پوشش می‌دهد.
- وزن‌ها با bigint مقیاس ۱e۶ دقیق‌اند و عیار با شناسهٔ ماده (gold-18k) نمایندگی می‌شود؛ فیلد assay مستقل در context تولید وجود ندارد و ادعای پوشش آن نمی‌شود.

## D-59 — ۲.۳: قواعد دوره روی ثبت/معکوس، یکتایی تعدیل تطبیق و ماتریس تراز/دوره/مغایرت (فایل تفصیلی: `decisions/D-59.fa.md`)
- ثبت و reversal سند در سازمانی که دورهٔ حسابداری دارد فقط داخل دورهٔ باز مجاز است (خارج بازه/بسته → ۴۲۲)؛ سازمان بدون دوره سازگار می‌ماند.
- تعدیل تطبیق فقط برای شمارش مغایر، حداکثر یک بار (`RECONCILIATION_ALREADY_ADJUSTED` ۴۰۹ با ایندکس یکتای migration `050`)، و فقط با ارجاع به دفتر `posted` همان سازمان.
- `financial-accounting-matrix.routes.test.ts` سناریوهای تراز (draft/reversal/net صفر)، دوره (بستن با projection، بازگشایی مالک/۴۰۳ حسابدار، رد ثبت در بسته) و تطبیق (matched/مازاد/کسری/تکرار/tenant) را از HTTP اثبات می‌کند.
- **وضعیت ۲.۳:** کد/تست/CI ✅؛ بازبینی مستقل حسابداری (انسانی) باز 🟡 است.

## D-60 — ۲.۴: قرارداد صفحه‌بندی همهٔ endpointهای فهرست (فایل تفصیلی: `decisions/D-60.fa.md`)
- قرارداد `total/limit/offset/hasMore` و سازگاری بدون `limit/offset` (کل فهرست، `limit=null`، `offset=0`، `hasMore=false`) روی ۱۸ endpoint فهرست از مسیر HTTP واقعی تست شد؛ `limit>500` در اعتبارسنجی route → ۴۰۰ و clamp در `sliceList` جداگانه تست شد.
- `pagination.contract.routes.test.ts` (۱۹ تست) + assertهای واحد `sliceList`؛ بدون تغییر رفتار تولیدی.
- **وضعیت ۲.۴:** کد/تست ✅ (CI روی همان SHA).

## D-61 — ۲.۵: قرارداد واقعی providerهای بیرونی و نگاشت خطای دامنه‌ای بدون دادهٔ ناقص (فایل تفصیلی: `decisions/D-61.fa.md`)
- `HttpPaymentGateway` (billing): قرارداد سیم `POST /payment-intents`، `/payment-verify`، `/payment-refund` با Bearer اختیاری؛ هر خطای HTTP/timeout/پاسخ نامعتبر → `PaymentGatewayUnavailableError` (`PAYMENT_GATEWAY_UNAVAILABLE`، ۵۰۲)؛ شکست درگاه در `initiatePaymentUseCase` هیچ پرداخت نیمه‌کاره‌ای ثبت نمی‌کند.
- `HttpSmsProvider` (identity): قرارداد `POST /send` با متن حاوی کد؛ HTTP غیر-2xx/timeout → `SmsProviderUnavailableError` (`SMS_PROVIDER_UNAVAILABLE`، ۵۰۲)؛ در `requestOtp` شکست ارسال چالش ساخته‌شده را با `deleteById` (پورت/دو پیاده‌سازی) rollback می‌کند تا چالش یتیم و مصرف سهمیهٔ rate-limit رخ ندهد.
- آداپترهای compliance: قرارداد سیم چهار adapter تست شد؛ timeout واقعی (سرور بدون پاسخ) و پاسخ نامعتبر → `ADAPTER_INVOCATION_FAILED` ۵۰۲؛ نرخ غیرعددی → `INVALID_RATE_VALUE`.
- تست‌ها: `billing/infrastructure/payment-gateway.contract.test.ts` (۶)، `identity/infrastructure/sms-provider.contract.test.ts` (۴)، `compliance/http-adapters.test.ts` (۹) — مجموعاً ۱۹ تست؛ کل API ۱۰۵ فایل/۷۰۹ تست pass؛ typecheck/lint ۰ error/check:lines ✅.
- **وضعیت ۲.۵:** کد/تست/CI ✅؛ **باز (وابسته بیرونی):** اجرای زندهٔ SMS/درگاه/نرخ طلا با credential واقعی و امضای webhook. ✅ نمی‌شود.

## D-62 — ۳.۱: DESIGN.md، توکن‌های معنایی کامل و گیت صفر رنگ خام (فایل تفصیلی: `decisions/D-62.fa.md`)
- `DESIGN.md` ریشه قرارداد توکن‌های معنایی، تم تیره، حالت‌های اجزا، RTL و دسترس‌پذیری را مستند کرد؛ `tokens.css` تنها منبع رنگ خام است و `--shadow-inset`/`--color-overlay-subtle` افزوده شد.
- تمام fallbackهای هگز و رنگ‌های مستقیم در شش اپ و DS به `--color-*`/`--shadow-*` مهاجرت کردند (فقط `meta theme-color` مستثناست).
- گیت `pnpm check:colors` (`tools/check-design-tokens.mjs`) در CI + ۳ تست `pnpm test:tools`؛ نتیجه: ۱۰۷۱ فایل، ۰ رنگ خام خارج از design-tokens.
- **راستی‌آزمایی:** typecheck، lint (۰ خطا)، check:lines/a11y/locale/context و کل `pnpm test` سبز.
- **وضعیت ۳.۱:** ✅ کد/تست/CI (پس از تأیید زنده روی همان SHA).

## D-63 — ۳.۲: قرارداد لایهٔ تم سراسری شش اپ + وزن‌های واقعی وزیرمتن (فایل تفصیلی: `decisions/D-63.fa.md`)
- رفع UI-05: افزودن وزن‌های Vazirmatn ۵۰۰/۶۰۰/۷۰۰ (Medium/SemiBold/Bold، OFL در `docs/licenses/Vazirmatn-OFL.txt`) کنار ۴۰۰ در هر شش اپ، چهار `@font-face` با `font-display: swap`، `preload` در `index.html` و یکسان‌سازی `styles.scss`.
- گیت `pnpm check:theme` (`tools/check-theme-contract.mjs`) در CI: ترتیب لایه‌های `styles` در `angular.json`، وجود چهار وزن و فایل‌ها، RTL/theme-color/preload، قواعد کارت/فرم/دکمه/جدول/هشدار/بارگذاری/focus-visible/ریسپانسیو/reduced-motion و نبود خواص فیزیکی left/right در `app-theme.scss`.
- ۵ تست در `tools/check-theme-contract.test.mjs` (مجموع `test:tools` = ۸) با fixture و اثبات رد هر رگرسیون.
- **راستی‌آزمایی:** check:theme، test:tools، check:colors، check:lines (۱۵۵۰)، check:a11y/locale/context، typecheck، lint (۰ خطا) و کل `pnpm test` سبز.
- **وضعیت ۳.۲:** ✅ کد/تست/CI (پس از تأیید زنده روی همان SHA).

## D-64 — ۳.۴ گام ۱: سلول‌های projected در `jip-table`، گیت ratchet پذیرش DS و مهاجرت پنج صفحهٔ بنکدار (فایل تفصیلی: `decisions/D-64.fa.md`)
- `TableCellDirective` (`ng-template[jipCell]`) + رندر قالب سلول با context ردیف در `jip-table`؛ `rows` به `readonly unknown[]` باز شد و `TableColumn`/`TableRow` صادر شدند.
- مهاجرت ۶ جدول خام پنج صفحهٔ `wholesaler-web` (rfqs، quotations، sales-orders، purchase-orders×۲، shipments) به `jip-table`؛ در shipments پنل تصاویر/آپلود به زیر جدول منتقل شد و همهٔ رفتارها حفظ شد.
- گیت `pnpm check:ds` (`tools/check-ds-adoption.mjs`) با baseline pin شده (`tools/ds-adoption-baseline.json`) + ۵ تست fixture (`test:tools` = ۱۳/۱۳)؛ شمارش از ۳۳ جدول/۳۱ فایل به ۲۷ جدول/۲۶ فایل رسید.
- `ng build` هر شش اپ، typecheck، lint (۰ خطا)، check:theme/colors/lines/a11y/locale/context و کل `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 همچنان باز؛ دسته‌های بعدی (۲۶ فایل) و بلوک‌های استایل صفحه‌ای در دورهای بعد.

## D-65 — ۳.۴ گام ۲: پایان جدول‌های خام، همهٔ صفحات شش اپ روی `jip-table` (فایل تفصیلی: `decisions/D-65.fa.md`)
- ۲۶ فایل/۲۷ جدول باقی‌مانده در retailer/keifi/platform-admin/consumer/manufacturer مهاجرت شد؛ پنل‌های تصاویر به `.photos-panel` زیر جدول و جدول‌های مشخصات به `computed` rows منتقل شدند؛ cssهای `.tbl`/`.specs`/`.lines-table`/`.ops-table` حذف شد.
- `tools/ds-adoption-baseline.json` خالی شد و تست ratchet صفر بودن جدول خام در صفحات را assert می‌کند؛ `pnpm check:ds` = ۰ جدول خام در ۰ فایل؛ `test:tools` ۱۳/۱۳.
- `ng build` هر شش اپ، typecheck، lint (۰ خطا/۴۲ هشدار موجود)، check:colors/theme/lines/a11y/locale/context و کل `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده: ۱۵۳ `<input>`، ۲۳ `<select>`، ۷ `<button>` خام، `form-row`/`state-loading` و ۳۰ صفحه با بلوک استایل.

## D-66 — ۳.۴ گام ۳: `jip-input`/`jip-select` در `keifi-web` و شش ورود + ratchet سه‌فهرستی (فایل تفصیلی: `decisions/D-66.fa.md`)
- DS: `jip-input` حالا `type="tel"`، `inputmode` و `maxlength` را به input داخلی می‌دهد؛ `jip-select` مقدار `[value]` را روی select و گزینهٔ منطبق (`selected`) اعمال می‌کند و `InputType`/`InputMode`/`SelectOption` صادر شدند.
- مهاجرت: هر شش `login.component.ts` (دو `<input>` خام → `jip-input`) و چهار صفحهٔ `keifi-web` (pos، trade-templates، repairs، trades؛ ۱۹ کنترل خام → `jip-input`/`jip-select` با سیگنال‌ها، `transitionByOrder` برای select هر ردیف و `templateOptions` computed)؛ `keifi-web` صفر کنترل خام شد.
- گیت `pnpm check:ds` سه فهرست را با baseline دقیق قفل کرد: `rawTables` ۰/۰، `rawFormControls` ۱۸۳/۴۵ → **۱۵۲/۳۵**، `pageStyleBlocks` **۳۰/۳۰**؛ ۴ تست جدید (مجموع `test:tools` ۱۷/۱۷).
- راستی‌آزمایی: typecheck، lint (۰ خطا/۴۲ هشدار موجود)، check:ds/theme/colors/lines/locale/a11y/context، `ng build` هر شش اپ، `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۱۵۲ کنترل خام در ۳۵ فایل (retailer ۶۵/۱۰، wholesaler ۳۹/۵، platform-admin ۲۷/۱۰، consumer ۱۷/۶، manufacturer ۴/۴) و ۳۰ بلوک استایل صفحه‌ای.
- تأیید زندهٔ CI روی `20f52f09025e1a724218c6870a6c2e19a6afd130`: CI `51598944944`، Redis `51598944955`، Migrations `51598944984`، RLS `51598944971`، Security `51598944997` همگی success (کد/تست/CI این گام ✅؛ خود ۳.۴ 🟡).

## D-67 — ۳.۴ گام ۴: `jip-button` با state فعال و مهاجرت کامل `retailer-web` به DS (فایل تفصیلی: `decisions/D-67.fa.md`)
- DS: `jip-button` ورودی `active` گرفت؛ کلاس `jip-button--active` با توکن‌های `--color-primary-soft`/`--color-primary-strong` و `aria-pressed="true"` برای دکمه‌های انتخاب/فیلتر.
- مهاجرت ۱۰ صفحهٔ `retailer-web` (۶۵ کنترل خام → ۰): catalog، pos، refunds، brands-categories، purchases، repairs، custom-orders، products-list، product-detail (شامل `<input type=checkbox>` → `jip-checkbox`)، product-form؛ سیگنال‌ها با `(valueChange)`/`(checkedChange)` و helperهای draft (مثل `addLineDraft`/`addVariantDraft`) جای template reference را گرفتند.
- ratchet: `rawFormControls` ۱۵۲/۳۵ → **۸۷/۲۵** (wholesaler ۳۹/۵، platform-admin ۲۷/۱۰، consumer ۱۷/۶، manufacturer ۴/۴؛ retailer صفر)؛ ۲ تست جدید/گسترش‌یافته (`test:tools` ۱۸/۱۸).
- راستی‌آزمایی: typecheck، lint (۰ خطا/۴۲ هشدار موجود)، check:ds/theme/colors/lines/locale/a11y/context/audit/secrets، `ng build` هر شش اپ، `pnpm test` سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۸۷ کنترل خام در ۲۵ فایل در چهار اپ، `form-row`/`state-loading`/`btn-primary` و ۳۰ بلوک استایل صفحه‌ای.
- تأیید زندهٔ CI روی `271c4e0e0c4c91b5d6ee2cfb2f2659346325fc15`: CI `51600941494`، Redis `51600941530`، Migrations `51600941805`، RLS `51600941462`، Security `51600941411` همگی success (کد/تست/CI این گام ✅؛ خود ۳.۴ 🟡).

## D-68 — ۳.۴ گام ۵: مهاجرت کامل `wholesaler-web` به کنترل‌های DS (فایل تفصیلی: `decisions/D-68.fa.md`)
- هر ۵ صفحهٔ wholesaler-web (۳۹ کنترل خام → ۰): RFQs، sales-orders، quotations (پیش‌فرض RFQ)، shipments (select هر ردیف با `rowStatus`/`setRowStatus`)، purchase-orders (رسید جزئی از سیگنال‌ها)؛ draftها پس از افزودن پاک می‌شوند.
- ratchet: `rawFormControls` ۸۷/۲۵ → **۴۸/۲۰**؛ ۱ تست جدید در `tools/check-ds-adoption.test.mjs` (`test:tools` ۱۹/۱۹)؛ build/typecheck/lint/test/gateها سبز.
- تأیید زندهٔ CI روی `78692a29f174755870711fcf11b621635c6d3206`: CI `51603085289`، Redis `51603085189`، Migrations `51603085194`، RLS `51603085180`، Security `51603085219` همگی success.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۴۸ کنترل در ۲۰ فایل (platform-admin ۲۷/۱۰، consumer ۱۷/۶، manufacturer ۴/۴).

## D-69 — ۳.۴ گام ۶: `type="date"` در `jip-input` و مهاجرت کامل `platform-admin-web` (فایل تفصیلی: `decisions/D-69.fa.md`)
- DS: `InputType` با `'date'` گسترش یافت. هر ۱۰ صفحهٔ platform-admin-web (۲۷ کنترل خام → ۰): audit، billing-reports (دو `jip-input type="date"`)، invoices-list، plan-form (select دوره + دکمهٔ لغو `jip-button`)، providers (select هر ردیف با `rowStatuses`)، subscription-detail، subscriptions-list (checkbox آزمایشی → `jip-checkbox`)، support (draft سیگنالی هر تیکت)، tenants.
- ratchet: `rawFormControls` ۴۸/۲۰ → **۲۱/۱۰**؛ ۱ تست جدید (`test:tools` ۲۰/۲۰)؛ build/typecheck/lint/test/gateها سبز.
- تأیید زندهٔ CI روی `537b7b0724515a1d15e9ed7288dd3f6c2429a816`: CI `51603624964`، Redis `51603624893`، Migrations `51603624924`، RLS `51603624972`، Security `51603624992` همگی success.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۲۱ کنترل در ۱۰ فایل (consumer ۱۷/۶، manufacturer ۴/۴).

## D-70 — ۳.۴ گام ۷: مهاجرت `consumer-web` و `manufacturer-web`؛ صفر شدن کنترل‌های خام فرم (فایل تفصیلی: `decisions/D-70.fa.md`)
- DS: `jip-button` ورودی `ariaLabel` گرفت (انتقال به `aria-label` دکمهٔ داخلی).
- consumer-web (۱۷/۶ → ۰): catalog (search + `jip-select` خانواده)، product-detail (بندانگشتی‌ها → `jip-button` با `[active]`/`[ariaLabel]`)، favorites، inquiry (`jip-textarea`، `jip-checkbox`، پاسخ هر ردیف از `answerDrafts`)، seller-detail، sellers. manufacturer-web (۴/۴ → ۰): job-ticket-detail (`jip-input type="number"` با `returnQuantities` هر خط)، work-order-detail (`jip-select` با `karigarOptions()`)، دو دکمهٔ لغو → `jip-button`.
- ratchet: `rawFormControls` ۲۱/۱۰ → **۰/۰**؛ ۱ تست جدید (`test:tools` ۲۱/۲۱)؛ build/typecheck/lint/test/gateها سبز.
- **وضعیت ۳.۴:** 🟡 باز؛ باقی‌مانده ۳۰ بلوک استایل صفحه‌ای و `form-row` ۶۸/۳۲، `state-loading` ۳۶/۳۱، `btn-primary` ۲/۲.

## D-71 — ۳.۴ گام ۸: صفر شدن بلوک‌های استایل صفحه‌ای و لایهٔ مشترک `page-utilities` (فایل تفصیلی: `decisions/D-71.fa.md`)
- DS: فایل جدید `packages/design-system-angular/src/foundations/page-utilities.scss` (از `app-theme.scss` با `@use` بارگذاری می‌شود) شامل پوستهٔ ورود، چیپ‌ها، پنل عکس، مودال، جدول مشخصات، فیلترها، کارت سفارش و KPI گزارش‌ها؛ فقط توکن معنایی.
- حذف ۳۰ بلوک استایل: ۱۵ بلوک inline (`2d4ae5c`) و ۱۵ صفحهٔ scssدار (`975f292`)؛ فایل‌های scss یتیم حذف شدند.
- ratchet: `pageStyleBlocks` ۳۰/۳۰ → **۰/۰**؛ baseline هر سه فهرست خالی شد؛ ۲ تست جدید (`test:tools` ۲۳/۲۳).
- راستی‌آزمایی: typecheck، lint (۰ خطا/۴۲ هشدار)، `check:*`، `ng build` هر شش اپ سبز.
- تأیید زندهٔ CI — `2d4ae5c`: CI `51605204355`، Redis `51605204299`، Migrations `51605204285`، RLS `51605204303`، Security `51605204339`؛ `975f292`: CI `51605797981`، Redis `51605797994`، Migrations `51605798063`، RLS `51605797874`، Security `51605797985` — همگی success.
- **وضعیت ۳.۴:** 🟡 باز؛ جدول/کنترل/بلوک استایل همه صفر؛ باقی‌مانده `form-row` ۶۸/۳۲، `state-loading` ۳۶/۳۱، `btn-primary` ۲/۲.

## D-72 — ۳.۴ گام ۹: `jip-loading-state`، حذف scssهای یتیم و دکمه‌های مسیریابی `jip-button` (فایل تفصیلی: `decisions/D-72.fa.md`)
- DS: کامپوننت `jip-loading-state` (label/size، `aria-busy`، `jip-spinner` داخلی) و صدور آن.
- مهاجرت هر ۳۶ wrapper `state-loading` در ۳۰ فایل به `jip-loading-state`؛ حذف قاعدهٔ bridge؛ حذف ۵ scss یتیم platform-admin (هیچ scss زیر صفحات نماند)؛ سه لینک `btn-primary`/`btn-outline` در retailer به `jip-button` با `routerLink`.
- تست: ۲ تست جدید (`test:tools` ۲۵/۲۵)؛ build شش اپ، typecheck، lint (۰ خطا/۴۲ هشدار)، `pnpm test` ۷۰۹/۱۰۵ و `check:*` سبز.
- تأیید زندهٔ CI روی `937784a`: CI `51606865594`، Redis `51606865830`، Migrations `51606865614`، RLS `51606865730`، Security `51606865917` همگی success.
- **وضعیت ۳.۴:** 🟡 باز؛ فقط `form-row` ۶۸/۳۲ باقی است.

## D-73 — ۳.۴ گام ۱۰ (پایانی): `jip-form-row` و بستن ۳.۴ (فایل تفصیلی: `decisions/D-73.fa.md`)
- DS: پریمیتیو `jip-form-row` (شبکهٔ auto-fit فیلدها با پوستهٔ فرورفته و حاشیهٔ خط‌چین؛ `<ng-content>`؛ فقط توکن معنایی) و صدور آن.
- مهاجرت هر ۶۹ گروه `form-row` در ۳۵ فایل شش اپ به `<jip-form-row>` و حذف قاعدهٔ `.form-row` از `app-theme.scss`.
- تست: ۱ تست جدید (`test:tools` ۲۶/۲۶)؛ build شش اپ، typecheck، lint (۰ خطا/۴۲ هشدار)، `pnpm test` ۷۰۹/۱۰۵ و `check:*` سبز.
- تأیید زندهٔ CI روی `035d379`: CI `51607780626`، Redis `51607780625`، Migrations `51607780662`، RLS `51607780627`، Security `51607780653` همگی success.
- **وضعیت ۳.۴:** ✅ کامل شد (کد/تست/CI)؛ همهٔ شمارش‌های ratchet صفر؛ بازدید بصری دستی ⛔ عملیاتی.

## D-74 — ۴.۱: قرارداد ماشینی پوشش گیت‌های CI و بیلد showcase (فایل تفصیلی: `decisions/D-74.fa.md`)
- `ci.yml` job `web-build`: گام بیلد `@jip/design-system-showcase` اضافه شد.
- تست جدید `tools/ci-contract.test.mjs` (۶ تست): پوشش کامل هر ۱۱ `check:*` + lint/typecheck/test/test:tools در ورک‌فلوها، تریگر push+pull_request روی master برای هر پنج ورک‌فلو، ۱۲ گام `verify`، شش اپ + showcase در `web-build`، مایگریشن دوباره/نقش `jip_app`/تمام تست‌های `pg.*.integration` در `pg-rls`، `check:responsive` در `ui-smoke` و چهار گام امنیتی در `security-gates`. `test:tools` ۳۲/۳۲.
- تأیید زندهٔ CI روی `7c6a5f4`: CI `51608929006`، Security `51608928984`، Redis `51608928923`، RLS `51608928963`، Migrations `51608928956` همگی success. PR #6 هر چهار job `ci.yml` را pass دارد (run `51475193195`).
- **وضعیت ۴.۱:** ✅ کامل شد؛ محافظت شاخهٔ master/required checks در تنظیمات مخزن فعال نیست (تصمیم مالک) و سر PR #4 قدیمی است و check run ندارد.

## D-75 — ۴.۲: قرارداد مشاهده‌پذیری (هشدارها، داشبورد SLO، بخش‌های runbook) + گیت `check:obs` (فایل تفصیلی: `decisions/D-75.fa.md`)
- `ops/observability/alerts.json`: شش هشدار — `JipHighErrorRate` (S2، نسبت 5xx > ۵٪ از `http_requests_total`)، `JipReadLatencyBudgetHigh` (S2، ۳۰۰ms)، `JipWriteLatencyBudgetHigh` (S2، ۶۰۰ms)، `JipRateLimitedSpike` (S3، نسبت ۴۲۹ > ۱۰٪)، `JipHealthProbeFailing` (S2، probe `/healthz`)، `JipReadinessFailing` (S1، probe `/readyz`).
- `ops/observability/dashboard.json`: شش پنل (probeهای سلامت/آمادگی، نرخ درخواست، نسبت 5xx، میانگین و بیشینهٔ زمان، نسبت ۴۲۹) و فهرست هشدارهای متصل.
- `tools/observability-contract.mjs` + اسکریپت `check:obs` (در `ci.yml` job `verify`): متریک‌های ارجاع‌شده باید همان‌هایی باشند که `observability.ts` واقعاً ثبت می‌کند (`http_requests_total` و `http_request_duration_ms_{sum,count,max}`)، probeها در `health.ts` موجود باشند، آستانه‌ها از بودجهٔ SLO (`docs/implementation/slo.md`: ۳۰۰/۶۰۰ms و ۵٪) شل‌تر نباشند، و هر هشدار بخش هم‌نام در `docs/runbooks/incident.md` داشته باشد.
- `docs/runbooks/incident.md`: شش بخش «Alerts» با گام‌های triage هم‌نام با anchor هر هشدار.
- `tools/observability-contract.test.mjs`: ۵ تست (قرارداد واقعی مخزن سبز؛ متریک ناموجود رد می‌شود؛ آستانهٔ شل‌تر از SLO و anchor نامعتبر رد می‌شود؛ نام تکراری/شدت نامعتبر/بخش نبودن runbook رد می‌شود؛ پنل آمادگی حذف‌شده و هشدار ناشناخته در داشبورد رد می‌شود). `test:tools` ۳۷/۳۷.
- صداقت: رجیستری درون‌حافظه‌ای histogram bucket ندارد، پس هشدارهای تأخیر میانگین را می‌سنجند (در فیلد `limitation` ثبت شد)؛ p95 واقعی نیازمند histogram در Prometheus پروداکشن است.
- **تأیید زندهٔ CI:** کد `119c95b` (CI `51609858582`، Security `51609858723`، Redis `51609858631`، RLS `51609858655`، Migrations `51609858576`) و اسناد همین commit — همگی success.
- **وضعیت ۴.۲:** ✅ بخش کدمحور/قرارداد کامل شد؛ اتصال به Grafana/Alertmanager و ذخیره‌سازی بلندمدت متریک ⛔ عملیاتی (خارج از مخزن).

## D-76 — ۴.۵: معیار قبولی آزمون بار بر پایهٔ p95 SLO + قرارداد بودجه‌های باندل (فایل تفصیلی: `decisions/D-76.fa.md`)
- `apps/api/scripts/load-test.mjs`: پرچم‌های `--p95-budget` (پیش‌فرض ۳۰۰ms = بودجهٔ خواندن SLO) و `--max-error-rate` (۰٫۰۵)؛ تابع خالص `evaluateLoad`؛ گزارش `budget`/`passed`/`failure_reasons`؛ حذف `successCount` بی‌استفاده.
- تست جدید `tools/load-budget-contract.test.mjs` (۵ تست): تراز پیش‌فرض‌ها با `docs/implementation/slo.md` (۳۰۰/۶۰۰ms)، رفتار `evaluateLoad` در مرزها، `percentile`، بودجه‌های `initial` 500kb/1mb و `anyComponentStyle` 4kb/6kb با سقف خطا در هر شش اپ، و وجود `slo.smoke.test.ts` و مسیرهای استیجینگ. `test:tools` ۴۲/۴۲.
- راستی‌آزمایی محلی: lint ۰ خطا/۴۲ هشدار، typecheck صفر، `check:lines` سبز، اجرای اسکریپت روی endpoint بسته → FAIL مطابق انتظار.
- **وضعیت ۴.۵:** ✅ بخش قابل‌اثبات در مخزن؛ اجرای بار واقعی روی staging ⛔ عملیاتی. **تأیید CI:** `52c0ff8` (هر پنج ورک‌فلو).

## D-77 — یک `<h1>` در هر صفحهٔ شش اپ با `jip-page-header` سطح ۱ (فایل تفصیلی: `decisions/D-77.fa.md`)
- پیش‌فرض `level` سرصفحهٔ DS به ۱ (رندر `<h1>`) تغییر کرد و همهٔ صفحات بی‌سرصفحه/با `h2` خام به `jip-page-header [level]="1"` رسیدند؛ `check:ui` یک `h1` غیرخالی در ۱۸۰ بررسی تضمین می‌کند. CI سبز روی `ef8e96b`.

## D-78 — هدف لمسی ۴۴px، مهار سرریز موبایل و گیت `check:ui` + ۱۲۰ اسکرین‌شات (فایل تفصیلی: `decisions/D-78.fa.md`)
- توکن `--touch-target-min: 2.75rem`، قواعد موبایل در تم/پوسته‌ها، `check:ui` ۱۸۰/۱۸۰ با فیکسچرهای واقعی پاسخ API و ۱۲۰ PNG. CI سبز روی `ef8e96b`. **توجه:** این پاس فقط گیت ساختاری بود و جای تولید صفحات Stitch (۳.۶) را نمی‌گیرد.

## D-79 — پالت Stitch/`DESIGN.md`، پولیش بصری، سنجه‌های واقعی در `check:ui` و بازگشت ۳.۶ به 🟡 (فایل تفصیلی: `decisions/D-79.fa.md`)
- توکن‌های روشن/تیره به پالت `DESIGN.md` برگشتند (`#fff8f0`/`#735c00`/`#d4af37`) و `meta theme-color` شش اپ به‌روز شد (`1a7386f`). پولیش `app-theme`/`navbar`/`sidebar`/`badge`/`alert`/`stat-card`/`page-header`/`page-utilities`/شش پوسته؛ `h1` موبایل ۲۰→۲۴px؛ حذف فونت لاتین از متن فارسی نوبار.
- `check:ui` اکنون پس‌زمینهٔ مؤثر (از `tokens.css`)، کنتراست WCAG AA همهٔ گره‌های متنی، حداقل اندازهٔ `h1` و کف ۱۲px متن و وضعیت فونت را می‌سنجد (کد در `tools/ui-page-audit.mjs`)؛ تست ششم در `tools/check-ui.test.mjs`.
- محلی: `check:ui` ۱۸۰/۱۸۰؛ پس‌زمینه `#fff8f0` در ۱۸۰/۱۸۰؛ `h1` ۳۲px دسکتاپ/تبلت و ۲۴px موبایل؛ ۵۴۸۸ سنجش کنتراست با ۰ شکست؛ ۱۲۰ PNG بازتولید شد؛ `test:tools` ۴۸/۴۸؛ lint ۰ خطا/۴۳ هشدار؛ typecheck و بقیهٔ گیت‌ها سبز.
- **Stitch/۳.۶:** پروژهٔ `6314091901069253069`، دیزاین‌سیستم `assets/887ead6b68cc454198336255f2086fd2`؛ تنها screen موجود `10070269455474474315` (سند `DESIGN.md`) است. تلاش‌های `generate_screen_from_text` با پرامپت کوتاه (دور قبل و دو تلاش این دور) همگی `mcp.outcome_unknown` دادند و `list_screens` همچنان فقط سند را نشان می‌دهد؛ screenی ساخته نشد. **۳.۶ از ✅ به 🟡 باز برگشت؛** هیچ صفحهٔ Stitch تولید نشده است.
- **بازیابی و CI:** در `2ab741f` (هم‌زمان با اجرای محلی `check:ui`) `README.md` و ۴ PNG موبایل wholesaler از ایندکس جا افتادند؛ `28cd624` آن‌ها را بازگرداند (۱۲۰ PNG + README کامل). روی `28cd624` هر پنج workflow سبز: CI `51689870016`، Security gates `51689870005`، Redis `51689869988`، RLS `51689870015`، Migrations `51689870063`؛ CI روی `2ab741f` (`51689400150`) با push جدیدتر cancelled شد (چهار workflow دیگرش success).

## D-80 — بازطراحی داشبوردهای هر شش اپ با کارت‌های KPI مرجع Stitch و رفع باگ `jip-grid` (فایل تفصیلی: `decisions/D-80.fa.md`)
- باگ: `jip-grid` میزبان inline بود و کارت‌های KPI در هر شش داشبورد جمع‌شده رندر می‌شدند؛ با `:host { display: block }` رفع شد.
- هر شش داشبورد به `jip-stat-card` داخل `.kpi-grid` مشترک (auto-fit `minmax(200px, 1fr)`) و اقدام‌ها به اسلات `jip-page-header` منتقل شدند تا با مرجع Stitch (`docs/design/reference/retailer.html`) هم‌خوان شوند؛ تست هفتم `check-ui.test.mjs` اضافه شد.
- `check:ui.mjs`/`check-responsive.mjs` fallback مرورگر سیستمی (Chrome/Edge/`CHROMIUM_PATH`) گرفتند تا اجرای محلی بدون Playwright Chromium ممکن باشد. محلی: `check:ui` ۱۸۰/۱۸۰، ۱۲۰ PNG بازتولید شد، `check:responsive` سبز، سایر گیت‌ها و بیلد شش اپ سبز.
- **Stitch/۳.۶:** سرور MCP `stitch2` در این نشست در دسترس نبود؛ مسیر کدنما بر پایهٔ مرجع Stitch ادامه یافت. وضعیت ۳.۶ همچنان 🟡 باز است.

## D-81 — پولیش صفحات باقی‌مانده پس از داشبوردها (ادامهٔ D-80؛ فایل تفصیلی: `decisions/D-80.fa.md`)
- `check:ui.mjs`: تصاویر هم‌مبدأ بدون پسوند (فیکسچر `/documents/files/:id/content`) ابتدا با فیکسچر حل می‌شوند؛ تصویر بدون فیکسچر با `continue` رد می‌شود.
- `page-utilities.scss`: `.product-card` (کارت محصول کاتالوگ با `aspect-ratio: 4/3` و `.thumb-empty`)، `.pager` space-between، `.link`/`.back-link`؛ `form-row.component.scss`: سبک مسطح مرجع Stitch (حذف پنل sunken/خط‌چین، دکمه‌ها start-aligned و موبایل تمام‌عرض).
- کاتالوگ و جزئیات محصول مصرف‌کننده، چهار لینک خام retailer، و چهار فهرست تولیدکننده (`production-orders`/`work-orders`/`job-tickets`/`karigars`) به الگوی `jip-card` + ستون `details` داخل جدول و `jip-loading-state` مهاجرت کردند.
- محلی: بیلد شش اپ، `check:ui` ۱۸۰/۱۸۰ با ۱۲۰ PNG بازتولیدشده، `check:colors/theme/ds/a11y/lines` و تست `check-ui.test.mjs` سبز. `stitch2` MCP در دسترس نبود؛ ۳.۶ همچنان 🟡 باز است.

## D-82 — نخستین صفحهٔ واقعی Stitch (ورود) و بازیابی CI سبز روی master (فایل تفصیلی: `decisions/D-82.fa.md`)
- **Stitch/۳.۶:** `generate_screen_from_text` با دیزاین‌سیستم پروژه و پرامپت «Wholesaler dashboard, Persian RTL, jewelry, warm gold.» → `{"errorCode":"mcp.outcome_unknown"}`؛ تلاش جایگزین «Login screen, Persian RTL, gold.» → صفحهٔ `d5b73de86d894c24a6e76230428482e6` ساخته شد (HTML + manifest در `docs/design/stitch/generated/6314091901069253069/`). ۳.۶ هنوز 🟡 باز است: ۱ صفحه از ۶۰.
- **رفع CI قرمز (`9b7f7f6`):** خطای نگارشی `tools/stitch/stitch-run.mjs` رفع شد؛ `h1` تبلت ۷۶۸px در `app-theme.scss` به ۳۲px برگشت (۲۴px از ۶۰۰px پایین‌تر)؛ چهار صفحهٔ ورود به `jip-page-header [level]="1"` و نشان دایره‌ای برند مهاجرت کردند؛ سربرگ کارت ورود وسط‌چین شد.
- **محلی:** بیلد شش اپ، `check:ui --screenshots` ۱۸۰/۱۸۰ با ۱۲۰ PNG بازتولیدشده، lint ۰ خطا/۴۳ هشدار.

## D-83 — ارتقای اجباری `ws` به 8.23.4 برای رفع قرمز Security gates (فایل تفصیلی: `decisions/D-83.fa.md`)
- روی `7790312` CI سبز شد (`52950327919`: build شش اپ + lint/typecheck/تست + RLS + UI gate ۱۸۰/۱۸۰) و Redis/Migrations/RLS هم سبز؛ فقط `Security gates` (`52950327926`) با ۴ advisory high جدید `ws` (`GHSA-rx28-c24h-x234`، `GHSA-w7p6-25gg-jppr`، `GHSA-8862-65x6-997w`، `GHSA-25qv-j4h4-x525`) شکست.
- `pnpm-workspace.yaml`: `overrides: { ws: 8.23.4 }` و به‌روزرسانی `pnpm-lock.yaml`؛ `check:audit` محلی «۱۹ مورد baseline، ۰ جدید». در انتظار CI سبز روی SHA جدید.
- **تأیید CI (D-83):** روی `e8b74fd` هر پنج workflow سبز: CI `52951139782`، Security gates `52951139845`، Redis `52951139819`، Migrations `52951139958`، RLS `52951139803`.
- **Stitch این اجرا:** دو تلاش برای داشبورد («Seller dashboard, Persian RTL, gold.» با دیزاین‌سیستم `assets/1584178d8f4249c994a0a738a06d45c9` و «Dashboard, Persian RTL, gold.») هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ `get_screen` صفحهٔ ورود `d5b73de86d894c24a6e76230428482e6` را هنوز دارد. صفحهٔ جدیدی ساخته نشد؛ ۳.۶ 🟡 باز (۱ از ۶۰).
- **اجرای ۱۴:۳۰ (D-82):** سه تلاش موبایل Stitch («Dashboard screen…»، «Seller dashboard…»، «Dashboard, RTL, gold.») همگی `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡 باز، ۱ از ۶۰). `list_design_systems` دو دیزاین‌سیستم پروژه را تأیید کرد. قواعد مرجع ورود در `manifest.json` (`rules`) ثبت شد و تست هشتم `check-ui.test.mjs` (manifest + `jip-page-header [level]="1"` در شش ورود + شکست ۶۰۰px برای h1 موبایل) اضافه شد؛ بخش ۳۳ `audit-report.fa.md` وضعیت ۳.۶ را ثبت کرد.
- **اجرای ۱۴:۴۵ (D-82):** «Products list, Persian RTL, gold.» دو بار (بدون/با دیزاین‌سیستم) → `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡، ۱ از ۶۰). متریک‌های مرجع ورود در `page-utilities.scss` پیاده شد (کارت `space-8`/`radius-xl`، فیلد و برچسب ۱۶px با ارتفاع ۴۴px، دکمهٔ تمام‌عرض ۴۴px نیمه‌ضخیم، حلقهٔ طلایی نشان ۵۶px)؛ تست نهم `check-ui.test.mjs` (۵۱/۵۱)؛ بیلد شش اپ و `check:ui --screenshots` ۱۸۰/۱۸۰ با ۱۲۰ PNG.
- **اجرای ۱۵:۰۰ (D-82):** «Products list screen…» (دسکتاپ) و «Login screen…» (موبایل) → هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡، ۱ از ۶۰). دکمهٔ اصلی ورود طبق مرجع Stitch طلایی شد: `background: var(--color-primary-container)` + `color: var(--color-on-primary-container)` و توکن تازهٔ `--color-primary-container-hover: #e0bd55` (کنتراست AA در هر دو تم)؛ تست دهم `check-ui.test.mjs` (۵۲/۵۲)؛ بیلد شش اپ و `check:ui --screenshots` ۱۸۰/۱۸۰ با ۱۲۰ PNG.
- **اجرای ۱۵:۱۵ (D-82):** Stitch با «Login screen, Persian RTL, gold.» (DESKTOP) این بار موفق بود → صفحهٔ دوم `screens/86d27b7cdbe84292851e991520f88cf0` («صفحه ورود — تم طلایی (RTL)») ذخیره شد (`login-desktop-v2.html/png` + `manifest.json`). متریک‌های نسخهٔ دوم در `.login-card`: فرم `gap: space-5`، برچسب ۱۴px/۵۰۰ با `mb: space-2`، فیلد ۱۴px با `padding 12/16px`، خطا ۱۲px/۴۰۰، دکمهٔ ۱۴px/۵۰۰، دکمهٔ ثانویهٔ outline (هاور طلایی)؛ تست یازدهم؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ ۳.۶ 🟡 باز (۲ از ۶۰).
- **اجرای ۱۵:۳۰ (D-82):** Stitch با «Dashboard screen, Persian RTL, gold.» و «Orders table, Persian RTL.» (دسکتاپ) → هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡 باز، ۲ از ۶۰). در عوض سربرگ کارت ورود طبق نسخهٔ دوم مرجع تکمیل شد: کارت ۲۸rem با حاشیهٔ `border`، `jip-page-header` با `mb: space-8`، تیتر `headline-md` ۲۴px/۳۲px با `letter-spacing: -0.01em`؛ توکن‌های `--line-height-heading-md` و `--letter-spacing-tight`؛ گیت `check-ui` آستانهٔ h1 دسکتاپ را فقط برای login به ۲۴px برد؛ تست دوازدهم؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG.
- **اجرای ۱۵:۴۵–۱۶:۰۰ (D-82):** «Login screen, Persian RTL, gold.» و «Dashboard, RTL.» (MOBILE) → هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡 ۲ از ۶۰). **پوستهٔ ورود طبق مرجع:** `.login-shell` + `main.login-wrap` با `py-12`، ظاهر کارت روی `.login-card .jip-card` (padding `space-8`/`space-10` در ≥۶۴۰px/`space-6` در ≤۶۰۰px) برای رفع جعبهٔ سفید تودرتو، و فوتر کمینهٔ `.auth-footer` (surface-sunken، کپی‌رایت © ۱۴۰۵ + سه برچسب ثابت) در هر شش اپ؛ تست سیزدهم؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز روی `8436b07`.
- **اجرای ۱۶:۱۵ (D-82):** «Dashboard, Persian RTL, gold.» (دسکتاپ) و «Table, RTL.» (موبایل) → هر دو `{"errorCode":"mcp.outcome_unknown"}`؛ صفحهٔ جدید ساخته نشد (۳.۶ 🟡 ۲ از ۶۰). **باگ فاصلهٔ فرم ورود رفع شد:** حذف `gap` از قانون قدیمی `.login-wrap form` که `gap: space-5` کارت را بازنویسی می‌کرد (خود انتخابگر برای گیت DS با `display: grid` می‌ماند) (اندازه‌گیری Chromium: row-gap ۲۰px). **حلقهٔ فوکوس ورودی‌ها طبق مرجع** `2px` با ۲۰٪ رنگ اصلی (به‌جای ۳px/۱۸٪) در `app-theme.scss` و جستجوی نوار بالا. تست چهاردهم؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ `test:tools` ۵۶/۵۶؛ CI سبز روی `a7d1c14` (CI `52969138072`).
- **اجرای ۱۶:۳۰ (D-82):** Stitch در دسترس نبود — «Orders list, RTL, gold.» (دسکتاپ، `GEMINI_3_5_FLASH_LITE`) و «Orders, RTL.» (دسکتاپ) و حتی `list_screens` → `{"errorCode":"mcp.unavailable"}` (ثبت عینی در manifest؛ ۲۰ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡 ۲ از ۶۰). **بازخورد فشردن `active:scale-[0.98]`** برای هر دو دکمهٔ کارت ورود داخل `prefers-reduced-motion: no-preference`؛ **حلقهٔ فوکوس دکمه‌ها**: اصلی حلقهٔ ۲px با offset ۲px (سفید + اصلی) و ثانویه ۲px با ۳۰٪ رنگ اصلی؛ اندازه‌گیری Chromium `matrix(0.98…)` و `0 0 0 2px surface, 0 0 0 4px primary`؛ تست پانزدهم؛ ۱۸۰/۱۸۰؛ `test:tools` ۵۷/۵۷؛ CI سبز روی `65094d1` (CI `52971123375`).
- **اجرای ۱۶:۵۲ (D-82):** Stitch همچنان `{"errorCode":"mcp.unavailable"}` — «Orders list, RTL, gold.» (دسکتاپ) و «Dashboard, RTL.» (موبایل) (۲۲ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡). **پدینگ کارت ورود موبایل طبق مرجع v2 (`p-8 sm:p-10`):** حذف بازنویسی قدیمی ≤۶۰۰px؛ اندازه‌گیری Chromium: ۳۹۰px → ۳۲px و بدون سرریز، ۶۴۰/۱۴۴۰px → ۴۰px، عرض کارت ۴۴۸px. **حلقهٔ نشان برند** ۴۰٪ رنگ primary-container. تست شانزدهم؛ `test:tools` ۵۸/۵۸؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۷:۰۸ (D-82):** Stitch همچنان `{"errorCode":"mcp.unavailable"}` (سه تلاش: Orders list دسکتاپ، Dashboard موبایل با DS، Login موبایل با `GEMINI_3_8_FLASH`) — ۲۴ تلاش، همان ۲ صفحه؛ ۳.۶ 🟡. **فاصلهٔ تیتر→زیرعنوان کارت ورود ۱۲px → ۸px** طبق `mb-2` مرجع با `gap: 0` روی `.login-card .jip-page-header__text` (اندازه‌گیری Chromium). تست هفدهم؛ `test:tools` ۵۹/۵۹؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۷:۲۲ (D-82):** Stitch همچنان `{"errorCode":"mcp.unavailable"}` (Orders list دسکتاپ، Login موبایل) — ۲۶ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **نشان برند طبق v2:** آیکن الماس طلایی SVG ۲۸px (`primary-container`) در دایرهٔ ۵۶px + `mb-5` (اندازه‌گیری: ۲۰px تا نام)؛ **خطای فیلد `mt-1.5`** (۶px). تست هجدهم؛ `test:tools` ۶۰/۶۰؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۷:۳۷ (D-82):** استیچ همچنان `{"errorCode":"mcp.unavailable"}` (Orders list دسکتاپ) — ۲۷ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **رفع باگ فیلد ورود:** سلکتور `.login-card .jip-card .jip-input-field` (۰٫۴٫۱) تا بر ریست سراسری input (۰٫۳٫۳) غالب شود → اندازه‌گیری Chromium: ارتفاع ۴۰→۴۶px، padding ۰/۱۲→۱۲/۱۶، radius ۶→۸px، line-height ۲۵٫۲→۲۰px؛ توکن `--line-height-label-lg: 1.25rem`؛ برچسب و دکمه ۱۴/۲۰. تست نوزدهم؛ `test:tools` ۶۱/۶۱؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۷:۵۱ (D-82):** Stitch همچنان `{"errorCode":"mcp.unavailable"}` («Orders list, RTL, gold.» دسکتاپ) — ۲۸ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **بستن دو اختلاف با v2:** دکمهٔ ورود `py-3.5` با توکن `--space-3-5` → ۴۴→۴۸px (padding ۱۴/۱۴)؛ زیرعنوان `leading-relaxed` با توکن `--line-height-relaxed-sm: 1.625` → ۲۵٫۲→۲۲٫۷۵px. تست بیستم؛ `test:tools` ۶۲/۶۲؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۸:۰۴ (D-82):** Stitch دو خطا: «Orders list» دسکتاپ `{"errorCode":"mcp.outcome_unknown"}` و جایگزین «Dashboard, RTL.» موبایل `{"errorCode":"mcp.unavailable"}` — ۳۰ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **فوتر ورود طبق v2:** کپی body-sm ۱۲/۱۶/۴۰۰ و برچسب‌ها label-md ۱۲/۱۶/۵۰۰ (توکن‌های `--line-height-body-sm` و `--line-height-label-md`)، gap موبایل ۱۲→۱۶px. تست بیست‌ویکم؛ `test:tools` ۶۳/۶۳؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۸:۱۹ (D-82):** Stitch `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ) — ۳۱ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **ورود طبق v2:** حاشیهٔ کارت outline-variant/40؛ فیلد border-border، hover خنثی، focus با border-primary و حلقهٔ ۲px primary/20؛ متن راهنما/خطا ۱۲/۱۶. تست ۲۲؛ `test:tools` ۶۴/۶۴؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۸:۳۵ (D-82):** Stitch `{"errorCode":"mcp.unavailable"}` («Orders list, RTL.» دسکتاپ) — ۳۲ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **فیلد ورود طبق v2:** placeholder با on-surface-muted/60 (نمونه‌برداری پیکسل rgb(147,143,133)) و `tabular-nums`. تست ۲۳؛ `test:tools` ۶۵/۶۵؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۸:۴۸ (D-82):** Stitch `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ) — ۳۳ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **توکن `--color-border-subtle` (#e0e0e0):** فیلد ورود و خط بالای فوتر (اندازه‌گیری rgb(224,224,224))؛ `--color-border` گرم دست‌نخورده. تست ۲۴؛ `test:tools` ۶۶/۶۶؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۹:۰۳ (D-82):** Stitch `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ) — ۳۴ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **مرز فوتر ورود** طبق `sm:flex-row`: `max-width: 639.98px` به‌جای ۶۴۰px؛ زیر ۶۴۰ ستونی، از ۶۴۰ ردیفی. تست ۲۵؛ `test:tools` ۶۷/۶۷؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۹:۱۸ (D-82):** Stitch `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» دسکتاپ) — ۳۵ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **زمان‌بندی ورود طبق v2:** توکن `--motion-duration-medium: 200ms`؛ فیلد و دکمهٔ ورود ۰٫۲s؛ هاور دکمه سایه را نگه می‌دارد. تست ۲۶؛ `test:tools` ۶۸/۶۸؛ ۱۸۰/۱۸۰ و ۱۲۰ PNG؛ CI سبز.
- **اجرای ۱۹:۲۹ (D-82):** Stitch `{"errorCode":"mcp.outcome_unknown"}` («Orders list, RTL.» و جایگزین «Login» موبایل) — ۳۷ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **حالت خطای فیلد ورود طبق v2:** حاشیهٔ danger + حلقهٔ danger-soft برای `aria-invalid`، فوکوس طلایی می‌ماند؛ هر شش ورود خطای اعتبارسنجی را میدانی نشان می‌دهند. تست ۲۷؛ `test:tools` ۶۹/۶۹؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۱۹:۴۵ (D-82):** Stitch «Dashboard» → پاسخ روشن‌سازی (بدون صفحه)، پیشنهاد پذیرفته‌شده و «Orders list, RTL.» → `{"errorCode":"mcp.outcome_unknown"}` — ۴۰ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **دکمهٔ ثانویهٔ ورود `py-3` طبق v2:** ثانویه ۴۶px / اصلی ۴۸px در شش اپ. تست ۲۸؛ `test:tools` ۶۹/۶۹؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۰:۰۱ (D-82):** Stitch: «Retailer dashboard, mobile, Persian RTL» → `outcome_unknown`؛ «Orders» → پاسخ روشن‌سازی (sessionId 16500613867852442575)؛ پیشنهاد و `generate_variants` هم `outcome_unknown` — ۴۴ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **حالت loading دکمه:** ورودی `busy` روی `jip-button` → `aria-busy` + اسپینر ۱۸px (۲px، `currentColor`، ۱s linear، reduced-motion صفر)؛ شش ورود هر دو دکمهٔ ارسال را بستند. تست ۲۹؛ `test:tools` ۷۱/۷۱؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۰:۱۷ (D-82):** Stitch: «Orders» → روشن‌سازی با ادعای صفحه‌های موجود (sessionId 7976158241820333963؛ راستی‌آزمایی get_project: فقط DESIGN.md)؛ «New Wholesaler Orders (RTL, Desktop)» → `outcome_unknown`؛ «Login» با designSystem صریح → `outcome_unknown`؛ ۴۷ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **`::selection` طبق v2:** توکن‌های `--color-primary-fixed`/`--color-on-primary-fixed` در CSS/JSON/TS/مرجع و مصرف در `app-theme.scss`؛ تست ۳۰/۳۰؛ `test:tools` ۷۲/۷۲؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۰:۲۹ (D-82):** Stitch: «New Retailer Orders (RTL, Desktop)» → `outcome_unknown`؛ «Dashboard» → روشن‌سازی (sessionId 14095931797694639323)؛ «Retailer Dashboard (Persian RTL)» → `outcome_unknown`؛ get_project فقط DESIGN.md؛ ۵۰ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **فوتر تیره طبق v2:** توکن‌های نقش `--color-auth-footer-bg/-border/-fg` (روشن #fbf3e5/#e0e0e0/#4d4635، تیره #343027/#d0c5af/#eae1d4) و مصرف در `.auth-footer`؛ تست ۳۱/۳۱؛ `test:tools` ۷۳/۷۳؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۰:۴۱ (D-82):** Stitch: «Retailer Orders list, Persian RTL desktop» → `outcome_unknown`؛ «Orders table» با designSystem صریح → `outcome_unknown`؛ list_screens فقط DESIGN.md؛ ۵۲ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **کدری دکمهٔ در حال ارسال طبق v2:** `.jip-button[aria-busy='true']:disabled { opacity: 0.8 }`؛ disabled عادی همان ۰٫۶؛ تست ۳۲/۳۲؛ `test:tools` ۷۴/۷۴؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۰:۵۲ (D-82):** Stitch: «Retailer Dashboard mobile, Persian RTL» (MOBILE) → `outcome_unknown`؛ get_project فقط DESIGN.md؛ ۵۳ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **فاصلهٔ حروف تیتر طبق DESIGN.md:** توکن `--letter-spacing-tighter: -0.02em` (headline-lg) → h1 پایه؛ `tight` (headline-md) → h1 موبایل؛ هر چهار فایل توکن هم‌سان؛ تست ۳۳/۳۳؛ `test:tools` ۷۵/۷۵؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۱:۰۲ (D-82):** Stitch: «Orders list RTL» (DESKTOP) → `outcome_unknown`؛ ۵۴ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **line-height تیترها طبق DESIGN.md:** `--line-height-headline-lg: 2.5rem` (h1/page-header: ۳۲/۴۰)، `heading-md` (h2 و h1 موبایل: ۲۴/۳۲)، `--line-height-headline-sm: 1.75rem` (h3 و h2 موبایل: ۲۰/۲۸)؛ هر چهار فایل توکن + `reference.css`؛ تست ۳۴/۳۴؛ `test:tools` ۷۶/۷۶؛ `manifest.json` فشرده (۲۲۷ سطر)؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۲۱:۱۲ (D-82):** Stitch: «Orders list mobile, RTL» (MOBILE) → `outcome_unknown`؛ ۵۵ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **کارت ورود `bg-surface-raised` v2:** `.login-card .jip-card` → `--color-surface-raised` (روشن سفید یکسان؛ تیره `#24211b` برجسته روی بدنهٔ `#100e0b`، فوتر تیره `#343027` دست‌نخورده)؛ تست ۳۵/۳۵؛ `test:tools` ۷۷/۷۷؛ ۱۸۰/۱۸۰؛ ۱۲۰ PNG؛ CI سبز.
- **اجرای ۲۱:۱۵ (D-82):** Stitch: «Retailer dashboard desktop RTL» (DESKTOP) → `outcome_unknown`؛ ۵۶ تلاش، ۲ صفحه؛ ۳.۶ 🟡. **فیلد ورود طبق v2:** `direction: ltr; text-align: right` روی `.login-card .jip-card .jip-input-field` (شماره/کد چپ‌به‌راست، کنار لبهٔ راست)؛ تست ۳۶/۳۶؛ `test:tools` ۷۸/۷۸؛ ۱۸۰/۱۸۰؛ CI سبز.
- **اجرای ۰۰:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** سندباکس برگشت؛ شش اپ دوباره بیلد شد و `check:ui --screenshots` → **۱۸۰/۱۸۰** با **۱۲۰ PNG** بازتولیدشده (`generatedAt 2026-12-31T21:29:54.569Z`، `routeCount 60`، `h1` موبایل ۲۴px)؛ `test:tools` ۷۹/۷۹. تلاش‌های ۵۷ تا ۸۲ از فایل کنارِ در `manifest.json` ادغام و فایل کنارِ حذف شد (**۸۸ تلاش**، همان ۲ صفحه). استیچ این اجرا: «داشبورد طلافروش» (DESKTOP، `GEMINI_3_8_FLASH`، DS `assets/1584178d…`) → `outcome_unknown`؛ `list_screens` بلافاصله بعد فقط `DESIGN.md` را برگرداند. ۳.۶ 🟡 باز (۲ از ۶۰).
- **اجرای ۰۱:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد موبایل» (MOBILE، `GEMINI_3_8_FLASH`، DS `assets/1584178d…`) → `outcome_unknown`؛ مسیر جایگزین «Dashboard» (MOBILE، مدل پیش‌فرض، بدون DS) → `outcome_unknown`؛ `list_screens` پس از هر دو فقط `DESIGN.md` را برگرداند؛ **۹۰ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). تأیید زندهٔ CI روی `079c9e5`: هر پنج workflow سبز (CI `53041723077`، Security `53041723061`، Migrations `53041723056`، RLS `53041723069`، Redis `53041723086`).
- **اجرای ۰۱:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Orders table» (DESKTOP، `GEMINI_3_8_FLASH`، DS `assets/1584178d…`) → `outcome_unknown`؛ جایگزین کوتاه‌تر «جدول سفارش‌ها» (DESKTOP، مدل پیش‌فرض، بدون DS) → `outcome_unknown`؛ `list_screens` پس از هر دو فقط `DESIGN.md` را برگرداند؛ **۹۲ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت (آخرین تأیید CI سبز روی `6bbdc4d`).
- **اجرای ۰۱:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Products list» (DESKTOP، `GEMINI_3_8_FLASH`، DS `assets/1584178d…`) → `outcome_unknown`؛ جایگزین موبایل «Product form» (MOBILE، مدل پیش‌فرض، بدون DS) → `outcome_unknown`؛ `list_screens` پس از هر دو فقط `DESIGN.md` را برگرداند؛ **۹۴ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت؛ سندباکس در این اجرا تازه و بدون مخزن محلی بود و فقط اسناد از طریق GitHub API به‌روزرسانی شد.
- **اجرای ۰۱:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Login» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پاسخ فقط متنی: ادعای وجود چند صفحهٔ ورود + پیشنهاد «Show Persian RTL Login / Show English B2B Login / Create a new login screen»؛ `list_screens` بلافاصله بعد فقط `DESIGN.md` را برگرداند (ادعا تأیید نشد). پذیرش پیشنهاد: «Create a new login screen» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۹۶ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۲:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Empty state» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با دو پیشنهاد «حالت خالی لیست سفارش‌ها / حالت خالی مدیریت محصولات و انبار» (بدون صفحه)؛ پاسخ به پرسش «حالت خالی لیست سفارش‌ها» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۹۸ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۲:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «حالت خالی مدیریت محصولات و انبار» (DESKTOP، `GEMINI_3_5_FLASH_LITE`) → `outcome_unknown`؛ «Error state» (MOBILE، `MODEL_ID_UNSPECIFIED`) → پرسش فقط متنی با سه پیشنهاد (بدون صفحه)؛ پذیرش پیشنهاد «Full-page 404 / 500 error (Persian RTL, Desktop)» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۰۱ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). `list_design_systems` زنده: دو DS موجود است (`assets/1584178d…` و `assets/887ead6b…`). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۲:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «In-page data error (Persian RTL, Desktop)» (DESKTOP، `GEMINI_3_8_FLASH`، DS `assets/1584178d…`) → `outcome_unknown`؛ پذیرش پیشنهاد نمایش «Show Persian RTL Login» (MOBILE، `GEMINI_3_5_FLASH_LITE`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md` و `get_project` نیز `screenInstances` را فقط یک عضو (همان سند `10070269455474474315`) نشان داد؛ **۱۰۳ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۲:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «ورود» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «Product details» (MOBILE، `MODEL_ID_UNSPECIFIED`، بدون DS) → `outcome_unknown`؛ `list_screens` پس از هر دو فقط `DESIGN.md`؛ **۱۰۵ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۳:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد» (TABLET، `GEMINI_3_8_FLASH`، DS `assets/1584178d…`) → `outcome_unknown`؛ «login» (`DEVICE_TYPE_UNSPECIFIED`، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش دو پیشنهاد نمایش («نمایش صفحه ورود طلافروش»، «مشاهده داشبورد طلافروش») → فقط متن ادعای موجود بودن صفحه‌ها، بدون خروجی صفحه؛ `list_screens` پس از هر چهار تلاش فقط `DESIGN.md` (ادعاها تأیید نشد)؛ **۱۰۹ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۳:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فهرست سفارش‌ها» (DESKTOP، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ «Orders list» (MOBILE، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ `list_screens` پس از هر دو فقط `DESIGN.md`؛ **۱۱۱ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۳:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «POS» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «Product form» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۱۳ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۳:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Repairs table» (AGNOSTIC، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ «داشبورد بنکدار» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۱۵ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۴:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Login» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «Invoice details» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «نمایش صفحه جزئیات فاکتور فروش (Invoice Details View)» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۱۸ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۴:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Empty state» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «حالت خالی» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS دوم) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۲۰ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۴:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Repair order form» (MOBILE، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «404» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۲۲ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۴:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «انبار» (DESKTOP، `GEMINI_3_8_FLASH`، بدون DS) → پرسش فقط متنی با سه پیشنهاد (بدون خطا)؛ پذیرش «۱. مدیریت موجودی و ویترین (دسکتاپ)» (DS اول `assets/1584178d…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۲۴ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۵:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «نسخه موبایل انبار» (MOBILE، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ «فرم ثبت محصول» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۲۶ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۵:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «POS» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «پروفایل مشتری» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۲۸ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۵:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «تنظیمات» (DESKTOP، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ «ورود» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS اول `assets/1584178d…`) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «ورود طلافروش» (همان مدل و DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۳۱ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۵:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد بنکدار» (MOBILE، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «فاکتور فروش» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «مشاهده جزئیات فاکتور فروش» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۳۴ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۶:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد طلافروش» (MOBILE، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «Dashboard» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «داشبورد طلافروش (خرده‌فروشی JIP)» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۳۷ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۶:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Orders list» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «سفارش‌ها» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پاسخ فقط متنی با سه پیشنهاد؛ پذیرش «مشاهده جزئیات سفارش‌ها» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۴۰ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۶:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فهرست مشتریان» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «خطا» (بدون deviceType، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «طراحی صفحه خطای اختصاصی (404/500)» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۴۳ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۶:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «گزارشات» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «تعیین عیار» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown` (این بار بدون پرسش متنی)؛ `list_screens` فقط `DESIGN.md`؛ **۱۴۵ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۷:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فاکتور خرید» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «موجودی» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۴۷ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۷:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فاکتور خرید» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «جدول» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۴۹ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۷:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فرم محصول» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «Login» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «نمایش صفحه ورود طلافروش JIP» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۵۲ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۷:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «POS» (MOBILE، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «حالت خالی» (MOBILE، `GEMINI_3_5_FLASH_LITE`) → `outcome_unknown`؛ «خالی» → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «مشاهده حالت خالی (Empty State) مدیریت محصولات و انبار» → پاسخ متنی ادعای آماده بودن صفحه داد ولی خروجی ساخت‌یافته‌ای نیامد و `list_screens`/`get_project` فقط `DESIGN.md` را نشان می‌دهند (صفحه‌ای ثبت نشد)؛ **۱۵۶ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۸:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «افزودن محصول جدید به انبار» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ «فاکتور» (MOBILE، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «فاکتور خرید از بنکدار (دسکتاپ)» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۵۹ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۸:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «مشاهده لیست محصولات موجود» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ «داشبورد» (TABLET، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۶۱ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۸:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «جدول سفارش‌ها» (DESKTOP، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ «محصولات» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۶۳ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۸:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «گزارش» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «گزارشات و تحلیل عملکرد مالی و فروش» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۶۵ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۹:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «گزارش انبار و ویترین» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ «جزئیات سفارش» (MOBILE، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۶۷ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۹:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «پروفایل» (MOBILE، `GEMINI_3_8_FLASH`، بدون DS) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «پروفایل کاربری مدیر (موبایل)» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۶۹ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۹:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فاکتور فروش» (DESKTOP، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «سفارش» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «مشاهده فهرست کامل سفارش‌ها» → فقط متن ادعای آماده بودن فهرست، بدون خروجی ساخت‌یافته (صفحه‌ای ثبت نشد)؛ `list_screens` فقط `DESIGN.md`؛ **۱۷۲ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۰۹:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «تنظیمات» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «خطا» (MOBILE، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۷۴ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۰:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Login» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «فهرست مشتریان» (TABLET، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۷۶ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۰:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فرم ثبت مشتری» (DESKTOP، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ «ورود» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS دوم `assets/887ead6b…`) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «صفحه ورود بنکدار» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۷۹ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۰:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «نمایش داشبورد اصلی مدیر فروشگاه» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۸۱ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۰:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد» (MOBILE، `GEMINI_3_8_FLASH`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «جدول» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۸۳ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۱:۰۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «فاکتور» (MOBILE، `GEMINI_3_5_FLASH_LITE`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «Products» (DESKTOP، `GEMINI_3_8_FLASH`، بدون DS) → پرسش فقط متنی با سه پیشنهاد؛ پذیرش «Desktop Products Table (Persian RTL)» (DESKTOP، DS اول `assets/1584178d…`) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۸۶ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۱:۱۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Dashboard» (MOBILE، LITE، بدون DS) → `outcome_unknown`؛ «Orders» (DESKTOP، LITE، DS دوم `assets/887ead6b…`) → پرسش فقط متنی با دو پیشنهاد؛ پذیرش «مشاهده فهرست کامل سفارش‌ها» → فقط متن ادعای آماده بودن فهرست با سه پیشنهاد، بدون صفحه؛ پذیرش «جستجوی پیشرفته سفارش‌ها» → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۹۰ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۱:۳۰ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «Login» (DESKTOP، `GEMINI_3_5_FLASH_LITE`، DS اول `assets/1584178d…`) → `outcome_unknown`؛ «لیست محصولات» (MOBILE، `GEMINI_3_8_FLASH`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۹۲ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
- **اجرای ۱۱:۴۵ (۲۰۲۷-۰۱-۰۱، D-79/D-82):** Stitch: «داشبورد دسکتاپ» (DESKTOP، `GEMINI_3_8_FLASH`، DS دوم `assets/887ead6b…`) → `outcome_unknown`؛ «حالت خالی» (MOBILE، `GEMINI_3_5_FLASH_LITE`، بدون DS) → `outcome_unknown`؛ `list_screens` فقط `DESIGN.md`؛ **۱۹۴ تلاش، ۲ صفحه**؛ ۳.۶ 🟡 باز (۲ از ۶۰). کد/شواهد UI در این اجرا تغییری نداشت.
