# احراز هویت و کنترل دسترسی (JWT + RBAC)

این سند رفتار امنیتی جاری API را بعد از فاز ۰.۵ پلن اجرایی توصیف می‌کند.

## ۱) احراز هویت — `plugins/auth-guard.ts`

- هر مسیر به‌جز allowlist عمومی نیازمند `Authorization: Bearer <accessToken>` است.
- توکن با HS256 (`identity/domain/jwt.ts`) بررسی می‌شود: الگوریتم، امضا (timing-safe)، انقضا.
- توکن معتبر → `request.user = { id, phone }`؛ توکن نامعتبر/منقضی → `401 UNAUTHENTICATED`.
- مسیرهای عمومی (exact): `/healthz`, `/readyz`, `/ops/health`, `/auth/otp/request`,
  `/auth/otp/verify`, `/auth/refresh`, `/auth/logout`.
- پیشوندهای عمومی: `/catalog/public`, `/docs`, `/documentation`, `/discovery/sellers`.
- `/admin/*` از JWT معاف است ولی خود routeها با `x-platform-key` (timing-safe و fail-closed
  با `503 PLATFORM_NOT_CONFIGURED` در نبود کلید) محافظت می‌کنند.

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
- مسیرهای معاف: `/admin/*`، `/auth/*` (خودشان با `roleResolver` نقش را از عضویت می‌خوانند)،
  `/me/*`، `/invitations/*`، مسیرهای عمومی allowlist، و درخواست‌های بدون هدر سازمان
  (routeهای tenant-required خودشان 400/401 می‌دهند).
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

## ۵) کارهای باقی‌مانده پیشنهادی

- جایگزینی کلید ثابت `x-platform-key` با JWT ادمین پلتفرم + نقش `platform_admin`.
- استخراج نقش پلتفرم برای مسیرهای `/admin/*` در audit trail و دو-مرحله‌ای (approval).
- جلوگیری از دسترسی هم‌زمان چندسازمانی با توکن‌های scopeدار (اختیاری: claim `org`).
- افزودن تست contract برای هر route جدید (سیاست پیش‌فرض write فقط owner/admin).
