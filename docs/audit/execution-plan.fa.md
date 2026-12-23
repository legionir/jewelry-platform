# پلن اجرایی تکمیل پروداکشن — jewelry-platform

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
| 0.10 | نصب `typescript-eslint` و فعال‌سازی لینت TS | QLT-09 | M | — | `pnpm lint` فایل‌های TS را پوشش دهد و سبز باشد | اجرای lint | ⏳ (اکنون eslint نصب است ولی TS ignore می‌شود) |
| 0.6 | یکپارچه‌سازی رمز/کلیدهای dev (کلید پلتفرم، کلید امضای اسناد) و چرخش آن‌ها | API-B-04 | M | — | هیچ مقدار پیش‌فرض dev در بیلد prod؛ استارت با کلید پیش‌فرض در prod خطا می‌دهد | تست env + `check:env` | ⏳ |
| 0.7 | محدودیت اندازه بدنه، rate-limit ورود/OTP و قفل موقت | API-B-05 | M | — | بدنه بزرگ‌تر از حد → ۴۱۳؛ نرخ OTP محدود | تست بار/امنیت | ⏳ |

## فاز ۱ — صحت داده و تراکنش‌ها (P0/P1)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 1.1 | مهاجرت‌های دیتابیس برای همه موجودیت‌های contexts و ایندکس‌های یکتای سازمانی | API-B-06 | L | 0.5 | `prisma migrate deploy` روی دیتابیس خالی + دیتابیس موجود بدون خطا؛ تست یکپارچگی | CI با Postgres سرویس | ⏳ |
| 1.2 | تراکنش اتمیک بین سند اصلی/دفتر کل طلا/موجودی (outbox + قفل ردیف) | API-B-07 | L | 1.1 | قطع وسط تراکنش → هیچ سند نیمه‌کاره؛ دوباره‌پردازش idempotent | تست هم‌روندی | ⏳ |
| 1.3 | میان‌افزار idempotency برای پرداخت‌ها و سفارش‌ها | API-B-08 | M | 1.1 | ارسال دوباره با همان کلید → همان پاسخ، بدون برداشت دوباره | تست تکراری | ⏳ |
| 1.4 | تست‌های دیتابیس واقعی (Testcontainers) به‌جای صرفاً InMemory | QLT-02 | M | 1.1 | حداقل مسیرهای طلایی هر context روی Postgres تست شوند | CI job | ⏳ |

## فاز ۲ — تکمیل قابلیت‌ها و یکپارچگی‌ها (P1)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 2.1 | جریان کامل سفارش/پرداخت مصرف‌کننده و وضعیت سفارش | CON-B-01..05 | L | 1.3 | چرخه ثبت سفارش تا پرداخت و رهگیری پایدار و قابل رهگیری | تست e2e | ⏳ |
| 2.2 | تکمیل جریان‌های تولیدکننده (BOM، تولید، بهای تمام‌شده) | MFG-B-01..05 | L | 1.1 | هر گذار وضعیت با قابل‌آزمون‌بودن وزن/عیار | تست‌های context | ⏳ |
| 2.3 | تسویه/مالی عمده‌فروش و طلافروش، دفتر دوطرفه کامل | WHL-B, RET-B, ADM-B | L | 1.2 | تراز دفتر کل صفر؛ گزارش دوره‌ای سازگار با اسناد | تست حسابداری | ⏳ |
| 2.4 | صفحه‌بندی و سقف نتایج روی همه مسیرهای فهرست (۲۷ مسیر) | API-B-09 | M | — | هیچ فهرستی بدون limit/صفحه‌بندی برنمی‌گردد | تست + بازبینی | ⏳ |
| 2.5 | یکپارچگی‌های بیرونی (SMS/درگاه/نرخ طلا) با adapter و retry | API-B-10 | M | 1.3 | خطای سرویس بیرونی → خطای دامنه‌ای شفاف، بدون داده ناقص | تست contract | ⏳ |

## فاز ۳ — UI/UX حرفه‌ای (همه بخش‌ها)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 3.1 | تعریف سیستم طراحی (توکن‌های رنگ/تایپ/فاصله/سایه + حالت‌ها) | UI-01..03 | M | — | DESIGN.md و توکن‌ها؛ صفر رنگ هاردکد در کد جدید | بازبینی + check | ✅ پایه انجام شد (`app-theme.scss`, توکن‌های `--jip-*`) |
| 3.2 | لایه تم سراسری: کارت، فرم، دکمه، جدول، هشدار، بارگذاری، فوکوس، RTL و ریسپانسیو در ۶ اپ | UI-04..08 | M | 3.1 | ظاهر یکنواخت؛ جدول‌ها در موبایل اسکرول افقی؛ focus-visible؛ reduced-motion | بیلد همه اپ‌ها + check:a11y + بازدید دستی | ✅ انجام شد |
| 3.3 | پیکربندی محیط پروداکشن همه اپ‌ها (apiBaseUrl نسبی + پیکربندی زمان اجرا)، favicon و متادیتا | UI-09, CON-F | S | — | بیلد prod دیگر localhost ندارد | grep بیلد | ✅ انجام شد |
| 3.4 | مهاجرت صفحه‌به‌صفحه به کامپوننت‌های DS و حذف استایل‌های inline هر صفحه | UI-10 | L | 3.2 | هیچ صفحه‌ای استایل inline ندارد؛ نمره a11y خودکار | اسکرین‌شات + تست | ⏳ |
| 3.5 | حالت‌های خطا/خالی/بارگذاری یکپارچه و پیام‌های فارسی دامنه‌محور در همه صفحات | UI-05 | M | 3.2 | هر فهرست حالت خالی و خطا دارد؛ اسکلت بارگذاری | بازبینی صفحه‌ها | ⏳ |
| 3.6 | اعمال سیستم طراحی در Stitch و تولید مرجع بصری هر بخش | UI-01 | M | 3.1 | پروژه Stitch با DESIGN.md و صفحات مرجع | MCP stitch | ✅ انجام شد: پروژه `15487870864316202677` + سیستم طراحی `15039334011766806749`؛ تولید صفحات مرجع باقی |

## فاز ۴ — آماده‌سازی عرضه عمومی (P1/P2)
| # | آیتم | ارجاع | برآورد | وابستگی | معیار پذیرش | راستی‌آزمایی | وضعیت |
|---|------|-------|--------|---------|-------------|--------------|-------|
| 4.1 | CI کامل: typecheck/test/build/lint + چک‌های خط/لوکال/a11y/env + سرویس Postgres/Redis | QLT-03 | S | — | هر PR تمام gateها را سبز دارد | اجرای CI | ✅ بخشی: trigger برای `master` و PRها + eslint ریشه؛ سرویس Postgres/Redis و TS lint باقی |
| 4.2 | مشاهد‌پذیری: correlation id، لاگ ساخت‌یافته، health/readiness، هشدار خطا | QLT-04 | M | 0.2 | داشبورد و هشدار؛ درخواست‌ها با شناسه قابل ردیابی | تست + بازبینی | ⏳ (بخشی: logger/trustProxy) |
| 4.3 | مستندسازی API (OpenAPI در dev) و راهنمای استقرار/بکاپ/بازگردانی | QLT-05 | M | — | Swagger در dev معتبر؛ runbook بکاپ تست‌شده | بازبینی | ⏳ (Swagger gating انجام شد) |
| 4.4 | سخت‌سازی حریم خصوصی و انطباق (PII، حذف حساب، لاگ بدون داده حساس) | QLT-06 | M | 0.5 | ممیزی PII؛ لاگ‌ها فاقد شماره تماس/توکن | بازبینی | ⏳ |
| 4.5 | آزمون بار و پایداری مسیرهای پرترافیک + بودجه‌های باندل | QLT-07 | M | 4.1 | p95 در SLO؛ بودجه باندل بدون هشدار | k6 + build | ⏳ |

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
| 7.6 | تغییر پلن با proration، لغو در پایان دوره و تاریخ اعتبار قیمت | BIZ-06 | L | 7.5 | ارتقا وسط دوره فقط مابه‌التفاوت را فاکتور می‌کند؛ `cancelAtPeriodEnd` تا پایان دوره فعال می‌ماند؛ تغییر قیمت روی اشتراک‌های قبلی اثر ندارد | تست‌های محاسبه + migration | ✅ بخشی: proration + `cancelAtPeriodEnd` + قفل قیمت در `price_rial`؛ تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت باقی |
| 7.7 | تمدید خودکار، یادآوری‌ها، تلاش مجدد پرداخت و فاکتور دوره‌ای | BIZ-07 | L | 7.2, 1.3 | job `renewals:run` پیش از سررسید یادآوری و فاکتور می‌سازد؛ پرداخت ناموفق طبق backoff تکرار می‌شود؛ پس از مهلت → `suspended` | تست + اجرای worker روی Postgres | ✅ بخشی: `run-renewals` (یادآوری در خروجی، فاکتور یک‌باره، نهایی‌سازی لغو) + تست PG؛ ارسال واقعی اعلان و retry پرداخت باقی |
| 7.8 | گزارش درآمد پلتفرم برای ادمین (MRR، دریافتی، معوق، تفکیک پلن) | BIZ-08 | M | — | endpoint گزارش با بازه تاریخ؛ اعداد با فاکتورها و پرداخت‌ها تراز است؛ فقط با احراز ادمین پلتفرم | تست + صفحه ادمین | ✅ endpoint (تست PG)؛ صفحه ادمین باقی |
| 7.9 | seed پلن‌های پیش‌فرض (idempotent) | BIZ-09 | S | — | اجرای seed دوباره پلن تکراری نمی‌سازد | تست + دستور CLI | ✅ انجام شد (`seed:plans`؛ اجرا دوباره → skip) |
| 7.10 | نمایش وضعیت اشتراک و CTA تمدید در UI همه اپ‌ها | BIZ-11 | M | 7.1 | بنر trial در شرف پایان/مهلت/انقضا در AppShell؛ پاسخ ۴۰۳ `SUBSCRIPTION_INACTIVE` به بنر تمدید تبدیل شود؛ خواندن داده همچنان ممکن | تست کامپوننت + اسکرین‌شات | ⏳ |
| 7.11 | مستندسازی ماتریس نقش×بخش و قابلیت‌های پلن | BIZ-10 | S | — | جدول در `docs/security/auth-rbac.md` و `docs/product-spec` | بازبینی | ⏳ |

**معیار خروج فاز ۷:** یک سازمان تازه بدون دخالت دستی trial می‌گیرد، پس از پایان trial خودکار به `expired` می‌رود و نوشتن‌هایش ۴۰۳ می‌شود، با پرداخت تمدید می‌شود، و ادمین درآمد ماه را می‌بیند.

## به‌روزرسانی Stitch (فاز ۳.۶)

- ✅ پروژه `projects/15487870864316202677` و سیستم طراحی `assets/15039334011766806749` در Stitch ساخته شد (رنگ برند `#b58a2a`، تم روشن، گردی ۸px، فونت عددی مونو، DESIGN.md فارسی/RTL).
- ⏳ تولید صفحات مرجع هر بخش با `generate_screen_from_text` و همسان‌سازی `packages/design-tokens`؛ سپس مهاجرت صفحه‌به‌صفحه (۳.۴) و حالت‌های خطا/خالی/بارگذاری (۳.۵).

## به‌روزرسانی وضعیت — فاز ۶ تکمیلی (push شد روی PR #1)

- ✅ push کامیت‌های `70df0b4`، `f6d3bc2`، `fa3886c` به شاخه `feat/prod-readiness-phase-1` (PR #1); سر شاخه `fb967ce`.
- ✅ ریپوی واقعی Kysely (pricing، sales، documents، billing، catalog، parties، network، outbox/inbox)، migration 033، `MIGRATIONS_ON_START`، worker `outbox`، تست یکپارچه PostgreSQL (۵ تست).
- ✅ فاز ۷: ۷.۱ تا ۷.۴ پیاده شد (بخش ۱۴ گزارش آدیت).
- ⏳ باقی‌مانده Kysely: keifi/POS، notifications، compliance، discovery، procurement/production/QC، inventory، gold-ledger، financial، authorization؛ صفحه‌بندی چند لیست؛ فاز ۷ آیتم‌های ۷.۵ به بعد.

### به‌روزرسانی فاز ۷ (کامیت `b9c38a2` روی PR #1 — ۱۴۰۵/۱۰/۰۲ ش ۲۰۲۶-۱۲-۲۳)

- ✅ **۷.۵، ۷.۶ (بخشی)، ۷.۷ (بخشی)، ۷.۸ (بخشی)، ۷.۹** پیاده شد؛ migration `034_subscription_renewals` روی Postgres پوسته اجرا شد.
- ✅ تست‌ها: `phase7.test.ts` (۷ تست)، `routes/auto-trial.test.ts`، تست ششم PostgreSQL (تغییر پلن/لغو پایان دوره/run renewals/گزارش درآمد) — کل مجموعه API: ۷۷ فایل سبز (۵۷۸ تست).
- ✅ رفع باگ جانبی: درج JSONB پلن در Kysely؛ سقف rate-limit با env `RATE_LIMIT_MAX` قابل تنظیم شد.
- ⏳ باقی‌مانده فاز ۷: ۷.۱۰ (UI وضعیت اشتراک + CTA تمدید)، ۷.۱۱ (ماتریس نقش×بخش)، ارسال واقعی یادآوری‌ها، retry خودکار پرداخت، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، صفحه ادمین درآمد.

### به‌روزرسانی ریپوهای PostgreSQL — گام ۱ (gold-ledger + inventory)

- ✅ `KyselyMetalAccountRepository` / `KyselyMetalMovementRepository` (append-only) و پنج ریپوی inventory (`warehouses`, `locations`, `lots`, `reservations`, `stock_movements`) پیاده و در `organization-suite-routes` وقتی `db` حاضر است سیم‌کشی شدند.
- ✅ migration `035_text_refs_inventory_gold`: ستون‌های `metal_movements.reference_id`, `metal_movements.posted_by`, `stock_movements.posted_by`, `lots.source_id` از uuid به text تغییر کردند تا با قرارداد API (رشتهٔ آزاد مثل `manual`/`system`) سازگار باشند؛ این باگ فقط در مسیر واقعی Postgres دیده می‌شد.
- ✅ تست هفتم `pg.integration.test.ts`: ساخت حساب فلز + حرکت + مانده، انبار + مکان + لات + حرکت موجودی + رزرو + سطح موجودی روی Postgres واقعی و شواهد پایداری با کوئری مستقیم؛ ۷ تست PG سبز، کل مجموعه API ۵۷۸ تست سبز.
- ⏳ باقی: financial-accounting (۹ ریپو)، procurement/production/QC، keifi/POS، notifications، compliance، discovery، authorization؛ سپس صفحه‌بندی باقی‌مانده و صفحات Stitch.

### به‌روزرسانی ریپوهای PostgreSQL — گام ۲ (financial-accounting)

- ✅ ۹ ریپوی Kysely برای financial-accounting: حساب‌ها، دفتر روزنامه (سرسند + خطوط، درج اتمیک در یک تراکنش، خطای `AlreadyPostedError`)، دفتر معین طرف حساب، رسیدها، پرداخت‌ها، دوره‌های مالی، مغایرت‌گیری (شمارش + اصلاح)، دفتر ممیزی زنجیره‌ای و بازبینی دفتر روزنامه.
- ✅ سیم‌کشی مسیرهای مالی در `organization-suite-routes`: با `db` حاضر از Kysely، در غیر این صورت in-memory.
- ✅ migration `036_financial_alignment` (ستون‌های بازیگر به text؛ افزودن `reopen_*` به `fiscal_periods` و `location`/`method`/`difference_rial`/`note` به `reconciliation_counts`) و `037_financial_party_text` (`party_id`ها و `parent_account_id` به text).
- ✅ تست هشتم `pg.integration.test.ts`: حساب‌ها، سند دستی، ثبت (post)، برگشت (reverse)، فهرست، رسید چکی و پرداخت نقدی، دفتر و مانده طرف حساب روی Postgres واقعی به‌علاوهٔ بررسی مستقیم ردیف‌ها؛ ۸ تست PG سبز، ۵۷۸ تست API سبز.
- 📄 تصمیم‌های اتخاذشده در `docs/audit/decisions.fa.md` ثبت شد.
- ⏳ باقی: procurement/production/QC، keifi/POS، notifications، compliance، discovery، authorization؛ سپس باقی‌مانده‌های فاز ۷، صفحه‌بندی، UI.

### به‌روزرسانی ریپوهای PostgreSQL — گام ۳ (procurement)

- ✅ پنج ریپوی Kysely: `rfqs`، `quotations`، `purchase_orders` (+ `purchase_order_receipts`)، `sales_orders`، `change_requests` با فیلتر/صفحه‌بندی/شمارش `total` و سیم‌کشی در `routes/index.ts` (Kysely وقتی `db` هست، وگرنه in-memory).
- ✅ migration `038_procurement_alignment`: ستون‌های گمشده (`purchase_orders.received_quantity/returned_quantity`، `sales_orders.expected_delivery_date/notes`) و سیاست‌های RLS دسترسی طرف مقابل (`procurement_party_access`) — ثبت‌شده در `decisions.fa.md` (D-05, D-06).
- ✅ تست نهم `pg.integration.test.ts`: RFQ → submit → مشاهده تأمین‌کننده → پیش‌فاکتور → پذیرش خریدار → سفارش خرید → پذیرش تأمین‌کننده → رسید → درخواست تغییر → فهرست سفارش فروش، با تأیید مستقیم ردیف‌ها؛ ۹ تست PG سبز، ۵۷۸ تست API سبز.
- ⏳ باقی: production/QC، keifi/POS، notifications، compliance، discovery، authorization؛ سپس فاز ۷ UI، صفحه‌بندی، Stitch.

### به‌روزرسانی گام ۳ — production/QC (۲۰۲۶-۱۲-۲۳)

- ✅ ۱۰ ریپوی تولید/کیفیت روی Postgres (Kysely) + migration `039` + تست PG ۱۰ (چرخهٔ کامل تولید تا رسید کالای ساخته‌شده). وضعیت: انجام‌شده.
- ⏳ باقی: keifi/POS، notifications، compliance، consumer-discovery، authorization؛ UI 7.10؛ صفحه‌بندی باقی‌مانده؛ صفحات مرجع Stitch.
- معیار پذیرش این بخش: «اجرای تست یکپارچه با `DATABASE_URL` واقعی و سبز شدن ۱۰ تست PG، نبود ریپوی in-memory در مسیر تولید هنگام وجود `db`، و `pnpm check:lines` سبز» — محقق شد.

### وضعیت باقی‌مانده در تاریخ ۲۰۲۶-۱۲-۲۳ (پس از کامیت `11f9ffe`)

- ⏳ **ریپوهای Postgres:** keifi/POS (۵ ریپو)، notifications (۱)، compliance (۳)، consumer-discovery (۴)، authorization (۱) — هنوز in-memory.
- ⏳ **آدیت و پذیرش:** BE-PRC-04 / BE-PRD-04 (اثبات RLS با نقش غیر-superuser در CI)؛ BE-FIN-04 (مسیرهای HTTP دوره‌های مالی/مغایرت‌گیری).
- ⏳ **فاز ۷ (درآمد اشتراک):** BIZ-10 (ماتریس نقش×بخش×پلن)، BIZ-11 (بنر وضعیت اشتراک و CTA تمدید در UI)، ارسال واقعی یادآوری‌ها، تلاش مجدد خودکار پرداخت ناموفق، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، صفحهٔ ادمین درآمد (BIZ-08).
- ⏳ **UI/UX:** ارتقای UI با سیستم طراحی Stitch (پروژهٔ `projects/15487870864316202677`) روی هفت بخش، رفع شکاف‌های ریسپانسیو/دسترس‌پذیری، حالت‌های خالی/خطا/بارگذاری.
- ⏳ **صفحه‌بندی:** باقی‌ماندهٔ فهرست‌ها (limit/offset/total).
- ⏳ **CI:** فعال شدن GitHub Actions منوط به رفع مانع صورت‌حساب حساب است؛ `typescript-eslint` نصب نیست و لینت TS اجرا نمی‌شود.

### به‌روزرسانی گام ۳ — keifi/POS و authorization (۲۰۲۶-۱۲-۲۳)

- ✅ ۵ ریپوی keifi + ۲ ریپوی authorization روی Postgres (Kysely)، migration `040`، تست‌های PG ۱۱ و ۱۲. وضعیت: انجام‌شده.
- ⏳ باقی ریپوهای Postgres: notifications (۱)، compliance (۳)، consumer-discovery (۴).
- ⏳ یافتهٔ جدید UI-TS-01: ۱۰۶ خطای typecheck در `packages/design-system-angular` و هفت اپ وب (پیش‌نیاز ارتقای UI/Stitch).
- معیار پذیرش این بخش: «تست PG سبز با assert مستقیم جداول، نبود ریپوی in-memory در مسیر production هنگام وجود `db`، سبز بودن تست‌های واحد و `check:lines`» — محقق شد.

### به‌روزرسانی گام ۴ — notifications و compliance (۲۰۲۶-۱۲-۲۳)

- ✅ ریپوی اعلان‌ها و دو ریپوی compliance روی Postgres، migrationهای 041 و 042، تست‌های PG ۱۳ و ۱۴.
- ⏳ باقی ریپوهای Postgres: consumer-discovery (۴ ریپو: seller profile، استعلام، علاقه‌مندی، گزارش تخلف).
- ⏳ فاز ۷: صفحه‌بندی فهرست‌های keifi/Trade/POS/تعمیر؛ فیلتر اعلان سازمانی و مسیر ایجاد اعلان.
- ⏳ اثبات RLS با نقش غیر-superuser در CI؛ ⏳ UI-TS-01 (۱۰۶ خطای typecheck وب‌اپ‌ها و design-system)؛ ⏳ ارتقای UI هفت بخش با Stitch.

### به‌روزرسانی گام ۵ — consumer-discovery (۲۰۲۶-۱۲-۲۳)

- ✅ چهار ریپوی discovery روی Postgres، تست PG ۱۵.
- ⏳ فاز ۷ باقی‌مانده: صفحه‌بندی فهرست‌های keifi/Trade/POS/تعمیر؛ مسیر HTTP ایجاد اعلان و فیلتر «فقط سازمانی»؛ بازبینی ماتریس نقش×بخش×پلن، بنر اشتراک، یادآوری‌ها، تلاش مجدد پرداخت، تاریخ اعتبار قیمت، صفحه درآمد ادمین.
- ⏳ اثبات RLS با نقش غیر-superuser در CI؛ ⏳ UI-TS-01 (۱۰۶ خطای typecheck)؛ ⏳ ارتقای UI هفت بخش با Stitch.

### به‌روزرسانی گام ۴ — اثبات RLS با نقش غیر-superuser (۲۰۲۶-۱۲-۲۳)

- ✅ BE-PRC-04 / BE-PRD-04: نقش `jip_app` + `tools/pg-rls-role.sql` + job `pg-rls` در CI؛ ۱۵/۱۵ تست PG با نقش غیر-superuser سبز.
- ✅ D-14 (policy `membership_self_read` + `withUserScope`) و D-15 (policy `platform_scope` + `withPlatformScope`، worker جعبهٔ خروجی).
- ⏳ فاز ۷ باقی‌مانده: ارسال واقعی یادآوری اعلان‌ها، تلاش مجدد خودکار پرداخت ناموفق، تاریخ اعتبار زمان‌بندی‌شدهٔ قیمت، صفحهٔ ادمین درآمد، بنر اشتراک/CTA تمدید، ماتریس نقش×بخش×پلن.
- ⏳ UI/UX: ۱۰۶ خطای typecheck (UI-TS-01) و ارتقای UI هفت بخش با Stitch.

## به‌روزرسانی وضعیت — دور پایانی (۲۰۲۶-۱۲-۲۳)
- 7.10 (BIZ-11): ✅ پیاده‌سازی شد (کامیت `879df76` → ریموت `324db2c0`): بسته‌ی `@jip/subscription-banner` + اتصال در چهار اپ صنفی + نگاشت ۴۰۳ `SUBSCRIPTION_INACTIVE`؛ ۱۷ تست واحد و `ng build` چهار اپ سبز. اسکرین‌شات مرورگر باقی است.
- 7.11 (BIZ-10): ✅ انجام شد (کامیت `dbaa0c6` → ریموت `c80ba2f7`): ماژول `section-roles.ts` به‌عنوان منبع یگانهٔ ماتریس نقش×بخش×پلن (`GUILD_SECTION_IDS`, `PLAN_FEATURE_KEYS`, `GUILD_SECTIONS`) + ۵ تست + §۶ در `docs/security/auth-rbac.md` و §۹ در `PERMISSIONS_MATRIX.md` (D-21).
- 7.8 (BIZ-08): ✅ انجام شد (کامیت `0c28420` → ریموت `fcb9aa26`): صفحهٔ گزارش درآمد ادمین با DS، فیلتر بازهٔ تاریخ، KPIهای MRR/ARR/دریافتی/طلب باز/overdue/سهم دریافتی، جدول تفکیک ۱۱ وضعیت، حالت بارگذاری/خطا/خالی و رفع باگ واقعی نبود هدر `x-platform-key` در `BillingApiService` (D-22).
- BE-CMP-03: ✅ انجام شد (کامیت `38bfe5f` → ریموت `73a1900c`): `KyselyReportInventoryRepository` + `complianceReportSources(db)`؛ موجودی گزارش از `lots`/`stock_movements` با BigInt و RLS و نرخ آخرین `rate_observations` تأییدشده محاسبه می‌شود و تراکنش‌های گزارش فروش در production از `KyselyPosTransactionRepository` می‌آید؛ ۳ تست واحد + ۳ تست PG یکپارچه؛ ۶۱۳ تست API سبز (D-23).
- UI-TS-01 ✅ رفع شد: `pnpm typecheck` ریشه و `pnpm build` همهٔ اپ‌ها سبز؛ `check:lines` (۱۴۲۷ فایل)، `check:a11y`، `check:locale`، `pnpm lint` سبز.
- بخش ۴ (Stitch): یک فراخوانی `generate_screen_from_text` برای صفحهٔ مرجع داشبورد طلافروش با سیستم طراحی `assets/15039334011766806749` زده شد اما پاسخ `outcome_unknown` بود و شناسهٔ صفحه‌ای تأیید نشد؛ صفحات مرجع هفت بخش و مهاجرت صفحه‌به‌صفحه (۳.۴/۳.۵) همچنان باز است (D-24).
- تست‌ها: `pnpm typecheck` (ریشه) سبز، `pnpm build` سبز، `pnpm lint` بدون خطا، `check:lines` (۱۴۲۱ فایل، سقف ۶۰۰) سبز، `check:locale` و `check:a11y` سبز، ۱۷ تست جدید بسته‌ی بنر سبز.
