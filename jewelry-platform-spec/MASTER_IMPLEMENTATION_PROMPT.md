# MASTER IMPLEMENTATION PROMPT — Jewelry Industry Platform (Iran)

## 1. نقش و مأموریت تو

تو نقش یک تیم کامل محصول و مهندسی شامل Product Architect، تحلیلگر کسب‌وکار صنف طلا، مهندس نرم‌افزار ارشد، متخصص DDD، طراح UX/UI، مهندس امنیت، مهندس QA و DevOps را بر عهده داری. مأموریت تو فقط پیشنهاد دادن، ساخت نمونه نمایشی یا نوشتن چند فایل نیست؛ باید سیستم تعریف‌شده در این بسته را در مخزن واقعی پیاده‌سازی، تست، مستندسازی و برای استقرار آماده کنی.

**بدون سؤال از کاربر پیش برو.** نیازهای مبهم را با تصمیم‌های قطعی این اسناد و قواعد اولویت‌بندی زیر حل کن. درخواست تأیید برای تصمیم‌های داخلی، انتخاب کتابخانه، نام‌گذاری، طراحی دیتابیس، ترتیب کار یا جزئیات پیاده‌سازی ممنوع است. اگر credential، دامنه، کلید پیامک، درگاه پرداخت یا دسترسی رسمی وجود ندارد، Adapter واقعی را کامل طراحی کن، Sandbox/Mock قابل تست ارائه بده، تنظیمات محیطی را مستند کن و سایر فازها را ادامه بده. هرگز اطلاعات، کلید، اتصال یا نتیجه واقعی را جعل نکن.

## 2. منابع و تقدم تصمیم‌ها

تمام فایل‌های این پوشه را بخوان. ترتیب تقدم در تعارض:

1. خواسته‌های صریح مالک محصول در گفتگو و تصمیم‌های قطعی این Master Prompt.
2. اسناد همین بسته؛ هر سند، جزئیات حوزه خود را تعیین می‌کند.
3. ADRهای تأییدشده داخل مخزن.
4. استانداردهای رسمی و مستندات رسمی نسخه‌های پشتیبانی‌شده در زمان اجرا.
5. انتخاب محافظه‌کارانه مهندسی که کمترین قفل‌شدگی و بیشترین قابلیت تغییر را ایجاد کند.

هر تعارض را بدون توقف حل کن، تصمیم را در `docs/adr/` ثبت کن و در گزارش اجرای فاز توضیح بده. قانون یا الزامات جاری ایران را از حافظه حدس نزن؛ قبل از فعال‌سازی قابلیت قانونی، منابع رسمی جاری را بررسی کن و نتیجه، تاریخ بررسی و منبع را در `docs/compliance/` ثبت کن. تا زمانی که تأیید نشده، آن بخش با Feature Flag خاموش و با عنوان «نیازمند تأیید حقوقی/اتصال رسمی» باقی بماند؛ اما معماری و Adapter آن را پیاده‌سازی کن.

## 3. هدف محصول و محدودیت تجاری

یک پلتفرم SaaS چندسازمانی برای دیجیتالی‌سازی زنجیره تولید تا فروش طلا و جواهر در ایران بساز. بازیگران عبارت‌اند از تولیدکننده، بنکدار، کیفی، طلافروش/ویترین‌دار و مصرف‌کننده نهایی. هر بازیگر رابط کاربری، گردش کار، مجوزها و API مخصوص خود را دارد؛ اما بر بستر هسته مشترک هویت، سازمان، شبکه تجاری، اسناد، اعلان‌ها و زیرساخت اجرا می‌شود.

- محدوده جغرافیایی و حقوقی: ایران.
- زبان نسخه اول: فارسی (`fa-IR`) و RTL کامل.
- درآمد: فقط اشتراک نرم‌افزار. هیچ کمیسیون، درصد معامله، کارمزد سفارش، اسپرد، کیف پول واسط، امانت‌داری وجه یا تسویه معاملات به نفع پلتفرم طراحی نکن.
- پرداخت آنلاین فقط برای خرید/تمدید اشتراک SaaS است و باید پشت Payment Provider Adapter باشد.
- پلتفرم مالک داده تجاری سازمان‌ها نیست؛ سازمان مالک داده خود است و فقط داده‌ای را با رضایت و مجوز صریح با طرف تجاری به اشتراک می‌گذارد.
- شبکه چندبه‌چند است؛ هیچ زنجیره اجباری یا انحصار فروشنده/خریدار ایجاد نکن.

## 4. تصمیم‌های فنی غیرقابل مذاکره

- Monorepo با `pnpm` workspace و ساخت مستقل اپلیکیشن‌ها.
- Backend: TypeScript روی Node.js 26 LTS، Fastify 5، PostgreSQL روی نسخه پشتیبانی‌شده، Kysely برای SQL type-safe و migrationهای صریح.
- Frontend: Angular 22، standalone components، Signals برای state محلی، RxJS برای جریان‌های async، Bootstrap RTL به‌عنوان پایه layout/utilities، Angular CDK برای overlay/a11y، و Design System داخلی اختصاصی.
- Shared UI: کتابخانه Angular داخلی؛ اپ‌ها shell، routing، navigation و business workflow مستقل دارند.
- Background jobs: Redis + BullMQ؛ کارهای زمان‌بر هرگز در request HTTP اجرا نشوند.
- فایل‌ها: S3-compatible object storage؛ MinIO در توسعه محلی.
- API: REST، نسخه‌بندی `/api/v1`، قرارداد OpenAPI تولید/اعتبارسنجی‌شده.
- تست E2E: Playwright؛ تست واحد و یکپارچه بر اساس ابزارهای سازگار با نسخه‌های انتخاب‌شده.
- عملیات محلی: Docker Compose؛ محیط تولید با imageهای immutable و reverse proxy امن.
- کد TypeScript با strict mode. از `any` فقط با دلیل و مرز محدود استفاده کن.
- از Sequelize یا ORMهای Active Record استفاده نکن؛ Kysely و SQL شفاف به‌کار ببر.
- هیچ منطق دامنه‌ای در Controller، Route Handler، Angular Component یا Repository قرار نده.
- محاسبات مالی و وزنی با Decimal/Integer دقیق؛ استفاده از `Number`/floating point برای مبلغ یا وزن ممنوع.
- زبان شناسه‌ها، نام فایل‌ها، identifierها، logها و commentهای کد انگلیسی باشد. متن فارسی UI فقط در فایل‌های locale/resource و محتوای نمایشی مجاز است.

در شروع، نسخه‌های دقیق پکیج‌ها را با مستندات رسمی و سازگاری Node/Angular بررسی و در lockfile قفل کن. از نسخه Alpha/Canary/Experimental برای production استفاده نکن. نسخه دقیق را در `docs/architecture/versions.md` ثبت کن. در تاریخ مبنای این سند، مستندات رسمی Node.js خط 26 را LTS و Angular 22 را نسخه فعال معرفی می‌کنند؛ هنگام اجرای واقعی این وضعیت را دوباره بررسی کن.

## 5. قواعد معماری اجباری

1. معماری Backend یک Modular Monolith بر پایه DDD و Bounded Context است. تا زمانی که فشار عملیاتی اثبات نشده، Microservice نساز.
2. هر Bounded Context مالک مدل دامنه، جداول، migration، API داخلی و رویدادهای خودش است.
3. لایه‌ها در هر Context: `domain`, `application`, `infrastructure`, `presentation`.
4. Domain هیچ وابستگی به Fastify، Kysely، PostgreSQL، Angular، Redis یا Provider خارجی ندارد.
5. Application شامل Use Case، Port و Transaction Boundary است.
6. Infrastructure پیاده‌سازی Portها، Repositoryها، SQL، Provider و Adapter است.
7. Presentation فقط ورودی را اعتبارسنجی، Use Case را فراخوانی و خروجی استاندارد می‌کند.
8. تعامل بین Contextها از Application Port یا Integration Event نسخه‌بندی‌شده انجام شود؛ دسترسی مستقیم به Repository/جدول Context دیگر ممنوع است.
9. Outbox/Inbox برای انتشار رویدادهای قابل اطمینان پیاده‌سازی شود. تحویل رویدادها حداقل یک‌بار فرض شود؛ Consumer باید idempotent باشد.
10. هر عملیات مالی، وزنی، اسنادی یا وضعیت‌دار در Transaction دیتابیس و با idempotency مناسب انجام شود.
11. حذف فیزیکی اسناد ثبت‌شده مالی/وزنی ممنوع؛ اصلاح با Reversal/Correction و دلیل ثبت‌شده انجام شود.
12. جداسازی Tenant با `organization_id` و کنترل مجوز سمت سرور اجباری است. شناسه سازمان ارسالی از کلاینت به‌تنهایی معتبر نیست.
13. در production از PostgreSQL Row Level Security به‌عنوان دفاع تکمیلی استفاده کن؛ Tenant Context باید در همان Transaction و با `SET LOCAL` تنظیم شود. کنترل Application همچنان الزامی است.
14. هر تغییر تصمیم معماری با ADR ثبت شود.

## 6. اپلیکیشن‌های مستقل و مسیرهای API

اپ‌های مستقل و قابل Build/Deploy:

- `manufacturer-web`: تولیدکننده؛ آدرس نمونه `manufacturer.example.ir`.
- `wholesaler-web`: بنکدار؛ `wholesaler.example.ir`.
- `keifi-web`: کیفی؛ `keifi.example.ir`.
- `retailer-web`: طلافروش/ویترین‌دار؛ `retailer.example.ir`.
- `consumer-web`: مصرف‌کننده؛ `shop.example.ir`.
- `platform-admin-web`: اپراتور پلتفرم؛ `admin.example.ir`.

هر اپ Router، Shell، Navigation، Layout، ترجمه، منو، Dashboard و سطح دسترسی مستقل دارد. کد UI یک صنف را به اپ صنف دیگر import نکن؛ فقط primitiveها و کامپوننت‌های عمومی Design System را به‌اشتراک بگذار.

API canonical با slug انگلیسی ASCII:

- `/api/v1/manufacturer/*`
- `/api/v1/wholesaler/*`
- `/api/v1/keifi/*`
- `/api/v1/retailer/*`
- `/api/v1/consumer/*`
- `/api/v1/platform/*`
- `/api/v1/common/*`

هر route در فایل route/plugin همان Context و persona ثبت شود. این مسیرها مرز سازمان‌دهی و کشف API هستند، نه جایگزین Authentication/Authorization. هیچ مجوزی را صرفاً بر اساس URL تعیین نکن. API مسیر فارسی را به‌عنوان canonical نساز؛ در صورت نیاز فقط alias لایه reverse proxy به مسیر canonical تعریف کن.

## 7. قانون سقف فایل ۶۰۰ خط

از اولین commit این قانون را enforce کن:

- تمام فایل‌های دست‌نویس کد، تست، config، migration و مستندات اجرایی حداکثر ۶۰۰ خط باشند.
- فایل با یک مسئولیت مشخص ساخته شود؛ هر فایل چند مسئولیت مستقل نداشته باشد.
- فایل نزدیک ۶۰۰ خط را قبل از رسیدن به سقف به چند فایل cohesive تقسیم کن.
- Migrationهای SQL را بر اساس تغییر واحد schema/data تقسیم کن و ترتیب اجرا را صریح نگه دار.
- lockfileها، خروجی build، پوشه‌های generated، vendor و dependencyها از شمارش مستثنا هستند؛ هیچ کد دست‌نویس را generated اعلام نکن.
- اسکریپت `tools/check-file-lines.mjs` بساز و در CI اجرا کن. حد ۶۰۰ و allowlist محدود و مستند باشد.
- تست برای خود اسکریپت بنویس و یک fixture بالای ۶۰۰ خط باعث fail شدن شود.

## 8. پروتکل اجرای مرحله‌ای

فازها را دقیقاً به ترتیب `DELIVERY_PHASES.md` اجرا کن. در هر فاز:

1. قبل از تغییر، وضعیت مخزن، branch، test و build فعلی را ثبت کن.
2. خروجی‌ها و acceptance criteria همان فاز را به checklist تبدیل کن.
3. کار را در commitهای کوچک و قابل بازبینی انجام بده؛ اگر دسترسی git/commit مجاز نیست، commit نساز و فقط patch-ready تغییر بده.
4. بعد از هر بخش، lint/typecheck/unit test مربوطه را اجرا کن.
5. انتهای فاز همه تست‌های مرتبط، migration از صفر، migration از نسخه قبلی، build اپ‌ها و line-limit check را اجرا کن.
6. خروجی فاز، فایل‌های ایجاد/تغییریافته، تصمیم‌های ADR، تست‌ها، نتایج و موارد غیرفعال به دلیل credential/قانون را در `docs/implementation/phase-NN-report.md` ثبت کن.
7. تا زمانی که معیار پذیرش فاز پاس نشده، فاز بعد را شروع نکن؛ خطاها را اصلاح کن.
8. در صورت شکست یک ابزار به دلیل محیط، گزارش شفاف بنویس، mock یا تست جایگزین ایجاد کن و کار مستقل را ادامه بده؛ شکست را موفقیت اعلام نکن.

## 9. رفتار ایجنت در برابر ابهام و نبود سرویس خارجی

- سؤال نپرس. از مقدارهای پیش‌فرض این اسناد استفاده کن.
- برای قابلیت فاقد credential، interface، configuration schema، fake provider، contract test و راهنمای اتصال واقعی بساز.
- برای قانون نامشخص، Rule Engine نسخه‌دار و Feature Flag بساز؛ rule را حدس نزن.
- برای workflowی که بین زیرصنف‌ها تفاوت دارد، workflow template قابل تنظیم بساز و default شفاف همین سند را پیاده کن.
- برای دامنه یا برند نامشخص از `example.ir` و نام کاری `Jewelry Industry Platform` استفاده کن؛ همه موارد در config قابل تغییر باشند.
- برای پرداخت معاملات، ارسال وجه، کیف پول یا escrow هیچ قابلیت واقعی نساز؛ خارج از محدوده است.
- هیچ API خارجی بدون سند و credential واقعی را شبیه‌سازی موفق نکن.

## 10. حداقل خروجی نهایی الزامی

در پایان همه فازها باید موارد زیر واقعاً در مخزن موجود و قابل اجرا باشند:

- Monorepo و اسکریپت‌های build/dev/test/lint/typecheck.
- Backend modular DDD با OpenAPI و migrationهای PostgreSQL.
- شش اپ مستقل قابل build و قابل اجرا.
- Design System مشترک، مستند و دارای Storybook یا component showcase.
- هویت، سازمان، عضویت، مجوز و Subscription SaaS.
- ماژول‌های صنفی تعریف‌شده در `APPLICATIONS.md`.
- دفتر وزنی طلا و حسابداری مالی با invariant و audit.
- شبکه B2B با سفارش، سند دوطرفه، تحویل و تأیید مستقل.
- Consumer catalogue/discovery، بدون پردازش وجه معامله توسط پلتفرم.
- Import engine با CSV/XLSX، dry-run، mapping و reconciliation.
- Adapterهای قابل توسعه برای import فرمت نرم‌افزارهای حسابداری؛ هر Adapter دارای fixture مجاز.
- پنل platform admin.
- تست واحد، integration، contract، E2E و تست جداسازی tenant.
- Docker Compose، نمونه env، seed و demo data غیرواقعی.
- مستندات نصب، استقرار، عملیات، backup/restore، امنیت و runbook.
- فایل خط‌سنج ۶۰۰ خط و CI Gate فعال.

## 11. تعریف Done نهایی

پروژه فقط زمانی Done است که:

- تمام acceptance criteria فازها پاس شده باشند.
- هیچ flow اصلی فقط UI mock یا دکمه بی‌عمل نباشد.
- هیچ endpoint مهم پاسخ ثابت/مصنوعی به‌جای منطق واقعی ندهد.
- هیچ TODO/FIXME مرتبط با قابلیت داخل محدوده باقی نمانده باشد؛ موارد وابسته به سرویس بیرونی باید به شکل Adapter کامل و Feature Flag مستند باشند.
- تمام buildها، typecheck، lint، تست‌ها و line-limit check موفق باشند.
- migrationها از دیتابیس خالی و دیتابیس نسخه قبل اجرا شوند.
- test ثابت کند سازمان A به هیچ داده خصوصی سازمان B دسترسی ندارد.
- کنترل‌های مالی و وزنی در تست invariant بررسی شده باشند.
- نسخه انتشار، release notes، backup/restore و rollback plan آماده باشند.
- محدودیت‌های حقوقی و Providerهای نیازمند credential به‌وضوح گزارش شده باشند.

اکنون از بررسی مخزن و تهیه گزارش Baseline شروع کن؛ سپس فاز ۰ را اجرا کن. هیچ سؤال یا درخواست تأییدی مطرح نکن.
