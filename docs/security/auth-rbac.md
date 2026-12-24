# احراز هویت و کنترل دسترسی (JWT + RBAC)

این سند رفتار امنیتی جاری API را بعد از فاز ۰.۵ پلن اجرایی توصیف می‌کند.

## ۱) احراز هویت — `plugins/auth-guard.ts`

- هر مسیر به‌جز allowlist عمومی نیازمند `Authorization: Bearer <accessToken>` است.
- توکن با HS256 (`identity/domain/jwt.ts`) بررسی می‌شود: الگوریتم، امضا (timing-safe)، انقضا.
- توکن معتبر → `request.user = { id, phone }`؛ توکن نامعتبر/منقضی → `401 UNAUTHENTICATED`.
- مسیرهای عمومی (exact): `/healthz`, `/readyz`, `/ops/health`, `/auth/otp/request`,
  `/auth/otp/verify`, `/auth/refresh`, `/auth/logout`.
- پیشوندهای عمومی: `/catalog/public`, `/docs`, `/documentation`, `/discovery/sellers`.
- `/admin/*` فقط وقتی از JWT معاف است که هدر `x-platform-key` با `PLATFORM_ADMIN_KEY` پیکربندی‌شده
  مطابقت کند (مقایسه timing-safe؛ بدون کلید پیکربندی‌شده هیچ درخواستی معاف نمی‌شود). در غیر این صورت
  همان جریان JWT + عضویت اجرا می‌شود؛ تیکت‌های پشتیبانی سازمانی (`/admin/support/tickets*`) با JWT و
  عضویت فعال سازمان محافظت می‌شوند. routeهای ادمین پلتفرم علاوه بر آن با `requirePlatform` و
  `503 PLATFORM_NOT_CONFIGURED` در نبود کلید fail-closed هستند.

## ۲) هویت کاربر در handlerها

- `currentUserId(request)` تنها منبع خواندن شناسه کاربر است:
  اگر auth-guard سوار باشد (`request.user !== undefined`) فقط توکن معتبر ملاک است و هدر
  `x-user-id` **نادیده گرفته می‌شود** (ضد جعل هویت).
- هدر `x-user-id` فقط در تست‌های per-contextی که guard را سوار نمی‌کنند fallback است.
- هوک `x-actor-id` در production routes هم منطقاً فقط زمانی fallback است که `request.user` نبوده باشد.

## ۳) کنترل دسترسی — `plugins/access-control.ts`

بعد از auth-guard و قبل از routeها اجرا می‌شود. برای هر درخواست دارای
`x-organization-id` (بعد از اعتبارسنجی UUID در tenant-context):

1. کاربر JWT باید در آن سازمان **عضویت فعال** (`status = active`) داشته باشد؛ وگرنه
   `403 FORBIDDEN` («کاربر عضو فعال این سازمان نیست.»).
2. نقش عضویت (`owner/admin/manager/accountant/warehouse/viewer`) از repository
   عضویت‌ها resolve می‌شود؛ نه از هدر.
3. مجوز لازم برای متد+مسیر از جدول `DOMAIN_POLICIES` تعیین و با ماتریس نقش→مجوز
   (`contexts/authorization/domain/permissions.ts`) چک می‌شود؛ در غیر این صورت
   `403 FORBIDDEN` با `details: { permission, role }`.
4. عضویت resolve‌شده روی `request.membership` قرار می‌گیرد.

نگاشت خلاصه (خواندن = GET/HEAD، نوشتن = بقیه متدها):

| پیشوند | خواندن | نوشتن |
|---|---|---|
| `/catalog` | `catalog:read` | `catalog:write` |
| `/sales`, `/sales-orders`, `/purchase-orders`, `/rfqs`, `/quotations`, `/invoices`, `/payments` | `order:read` | `order:write` |
| `/pricing`, `/parties`, `/production-orders`, `/work-orders`, `/boms`, `/routings`, `/plans`, `/karigars` | `order:read` | `order:write` |
| `/metal-accounts`, `/accounts`, `/journal-entries` | `ledger:read` | `ledger:write` |
| `/warehouses`, `/stock`, `/lots` | `warehouse:read` | `warehouse:write` |
| `/reports`, `/dashboards` | `report:read` | `report:write` |
| `/documents` | `document:read` | `document:write` |
| `/discovery` | `discovery:read` | `discovery:write` |
| `/discovery/moderation` | `discovery:moderate` | `discovery:moderate` |
| `/network` | `discovery:read` | `discovery:write` |
| `/organizations` | `org:read` | `org:update` |
| `/organizations/:id/members` (GET/DELETE/POST) | `member:read` | `member:remove` / `member:role_change` / `member:invite` |
| `/api/v1/keifi` | `order:read` | `order:write` |
| `/api/v1/import` | `catalog:read` | `catalog:write` |
| `/api/v1/compliance` | `report:read` | `report:write` |
| `/notifications` | `org:read` | `org:read` |
| پیش‌فرض (نام‌نگاشت‌شده) | `org:read` | `org:update` (فقط owner/admin) |

- **fail-closed برای نوشتن‌های نام‌نگاشت‌شده:** هر پیشوند جدید تا افزودن به جدول، فقط برای
  owner/admin مجاز است (سخت‌گیرانه‌تر از ماتریس، نه بازتر).
- مسیرهای معاف: درخواست `/admin/*` که auth-guard کلید پلتفرم آن را تأیید کرده (`request.platformAdmin`)،
  `/auth/*` (خودشان با `roleResolver` نقش را از عضویت می‌خوانند)، `/me/*`، `/invitations/*`،
  مسیرهای عمومی allowlist، و درخواست‌های بدون هدر سازمان (routeهای tenant-required خودشان 400/401
  یا 401 از auth-guard می‌دهند). `/admin/support/tickets*` برای کاربران سازمانی از همین کنترل
  عضویت/مجوز عبور می‌کند.
- عضویت‌ها و مسیرهای `/me/memberships` فقط با JWT معتبر؛ هدر سازمان به‌تنهایی هیچ دسترسی
  ایجاد نمی‌کند.

## ۴) تست‌ها

- `apps/api/src/plugins/access-control.test.ts` — جدول نگاشت مجوزها، عضو غیرسازمان (403)،
  عضویت suspended، viewer (خواندن OK/نوشتن 403)، owner، حذف عضو توسط manager (403)،
  مسیرهای عمومی/معاف.
- `apps/api/src/app.auth-rbac.test.ts` — جریان کامل روی اپ واقعی: OTP → JWT →
  `/me/memberships` → دسترسی به سازمان شخصی (owner) → 403 برای سازمان دیگر →
  403 viewer روی نوشتن؛ هدر جعلی `x-user-id` بدون توکن → 401.
- `apps/api/src/plugins/auth-guard.test.ts` — allowlist، امضا/انقضا، معافیت `/admin`.
- `apps/api/src/app.route-coverage.test.ts` — شمارش خودکار همه‌ی routeهای ثبت‌شده:**>۸۰ مسیر محافظت‌شده**
  بدون توکن (فقط هدر جعلی `x-user-id`/`x-platform-key`/`x-organization-id`) باید ۴۰۱ یا رد اعتبارسنجی
  شوند و هیچ‌کدام 2xx ندهند؛ همه‌ی مسیرهای `/admin` بدون کلید معتبر نباید به handler برسند؛ مرز کلید
  پلتفرم معتبر/نامعتبر؛ هر شش نقش روی خواندن و نوشتن `/catalog/families` طبق ماتریس تست می‌شوند؛
  تیکت پشتیبانی بدون JWT → ۴۰۱، با JWT عضو سازمان → ۲۰۱/۲۰۰، با سازمان غیرعضو → ۴۰۳.

## ۵) کارهای باقی‌مانده پیشنهادی

- جایگزینی کلید ثابت `x-platform-key` با JWT ادمین پلتفرم + نقش `platform_admin`.
- استخراج نقش پلتفرم برای مسیرهای `/admin/*` در audit trail و دو-مرحله‌ای (approval).
- جلوگیری از دسترسی هم‌زمان چندسازمانی با توکن‌های scopeدار (اختیاری: claim `org`).
- (انجام شد در `app.route-coverage.test.ts`) تست contract خودکار برای همه routeهای ثبت‌شده؛
  routeهای جدید به‌طور خودکار در پوشش قرار می‌گیرند. بازبینی امنیتی مستقل انسانی همچنان باز است
  (این تست‌ها self-review خودکارند، نه ممیزی مستقل).

## ۶) ماتریس بخش × نقش × قابلیت پلن (BIZ-10)

مرجع کد: `apps/api/src/contexts/authorization/domain/section-roles.ts` (`GUILD_SECTIONS`،
`PLAN_FEATURE_KEYS`)؛ تست نگهبان: `apps/api/src/contexts/authorization/section-roles.test.ts`
(هر مجوز باید در `ALL_PERMISSIONS` و هر قابلیت در seed پلن‌ها موجود باشد).

### ۶.۱ بخش‌ها و مدل دسترسی

| بخش | اپ | مدل احراز | مجوز خواندن | مجوز نوشتن | قابلیت‌های پلن |
|---|---|---|---|---|---|
| API (سازمانی) | — | JWT + عضویت | `org:read` `catalog:read` `order:read` `report:read` | `order:write` `catalog:write` `report:write` | `api` |
| تولیدکننده | `manufacturer-web` | JWT + عضویت | `order:read` `catalog:read` `warehouse:read` `report:read` | `order:write` `catalog:write` `warehouse:write` | `core` `inventory` `reports` |
| طلافروش | `retailer-web` | JWT + عضویت | `warehouse:read` `catalog:read` `order:read` `ledger:read` | `order:write` `catalog:write` `warehouse:write` | `core` `inventory` `pos` |
| عمده‌فروش | `wholesaler-web` | JWT + عضویت | `warehouse:read` `catalog:read` `order:read` `report:read` | `order:write` `catalog:write` `warehouse:write` | `core` `inventory` `network` |
| کیفی (کیف/تعمیرگاه) | `keifi-web` | JWT + عضویت | `order:read` `catalog:read` `warehouse:read` | `order:write` `warehouse:write` | `core` `pos` |
| مصرف‌کننده | `consumer-web` | عمومی (بدون عضویت) | `discovery:read` | — | `network` |
| ادمین پلتفرم | `platform-admin-web` | هدر `x-platform-key` (بدون JWT) | `platform:tenant_read` `platform:support_read` `platform:provider_read` `platform:audit_read` | `platform:tenant_write` `platform:support_write` `platform:provider_write` `platform:outbox_replay` (همراه تأیید دو-مرحله‌ای) | — (مدیریت پلتفرم) |

### ۶.۲ نقش عضویت × بخش (برنامه‌ریزی‌شده از `PERMISSIONS_MATRIX`)

`✓` = خواندن و نوشتن بخش، `R` = فقط خواندن، `~` = نوشتن جزئی (زیرمجموعه‌ای از مجوزهای نوشتن)،
`—` = دسترسی ندارد. نقش‌ها همان شش نقش §۳ هستند.

| نقش | API | تولیدکننده | طلافروش | عمده‌فروش | کیفی | مصرف‌کننده | ادمین پلتفرم |
|---|---|---|---|---|---|---|---|
| owner / admin | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | دسترسی با کلید پلتفرم (نقش عضویت بی‌ربط) |
| manager | ~ (`report:write` ندارد) | ✓ | ✓ | ✓ | ✓ | R | — |
| accountant | R + `report:write` | R + `report:write` | R (بدون نوشتن انبار/سفارش) | R + `report:write` | R | R | — |
| warehouse | ~ (فقط `order:write`) | ~ (`warehouse:write`, `catalog:write`) | ~ | ~ | ~ (`order:write`, `warehouse:write`) | R | — |
| viewer | R | R | R | R | R | R | — |

- نقش هرگز از هدر خوانده نمی‌شود؛ از عضویت فعال سازمان resolve می‌شود (§۳).
- نوشتن‌های نام‌نگاشت‌شده پیش‌فرض فقط owner/admin (fail-closed §۳).
- قابلیت‌های پلن (`core`, `inventory`, `pos`, `accounting`, `network`, `reports`, `api`) همان
  کلیدهای `features` در پلن‌های seedشده (`scripts/seed-plans.ts`) و ماژول `billing/domain/plan.ts`
  هستند؛ سقف‌های عددی جدا: `maxUsers`, `maxLocations`, `maxSkus`, `maxMonthlyOrders`.
- وضعیت اشتراک (`SubscriptionInactiveError`) جدا از این ماتریس است: همه نوشتن‌ها (به‌جز
  مسیرهای معاف) با ۴۰۳ `SUBSCRIPTION_INACTIVE` مسدود و خواندن آزاد می‌ماند؛ بنر تمدید در
  `@jip/subscription-banner` نمایش داده می‌شود.
