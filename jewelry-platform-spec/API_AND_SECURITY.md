# API, Authentication, Authorization & Security

## 1. API Conventions

- Base URL: `https://api.<domain>.ir/api/v1`.
- JSON UTF-8 و ISO-8601 در backend؛ locale و تاریخ نمایشی در frontend.
- Route path انگلیسی ASCII و plural resource naming.
- OpenAPI 3.1 منبع قرارداد است و در CI validate شود.
- API clientهای Angular از OpenAPI/generated schema یا typed contract مشترک ساخته شوند؛ type دستی تکراری ممنوع.
- Request validation قبل از ورود به Application انجام شود.
- Response envelope یکنواخت و pagination مشخص.

### Route namespaces

```text
/api/v1/manufacturer/...
/api/v1/wholesaler/...
/api/v1/keifi/...
/api/v1/retailer/...
/api/v1/consumer/...
/api/v1/platform/...
/api/v1/common/...
```

Common فقط قابلیت واقعاً مشترک مانند profile، upload و notification preference را دربر می‌گیرد؛ domain API هر صنف در namespace مخصوص خودش باقی بماند.

### نمونه endpointها

```text
POST   /api/v1/identity/otp/request
POST   /api/v1/identity/otp/verify
POST   /api/v1/identity/sessions/refresh
POST   /api/v1/identity/sessions/revoke

GET    /api/v1/manufacturer/dashboard
GET    /api/v1/manufacturer/production-orders
POST   /api/v1/manufacturer/production-orders
GET    /api/v1/manufacturer/work-orders/:id
POST   /api/v1/manufacturer/work-orders/:id/issue-material
POST   /api/v1/manufacturer/work-orders/:id/record-output
GET    /api/v1/manufacturer/gold-ledger/accounts
POST   /api/v1/manufacturer/gold-ledger/movements
GET    /api/v1/manufacturer/catalog/skus

GET    /api/v1/wholesaler/dashboard
POST   /api/v1/wholesaler/purchase-orders
POST   /api/v1/wholesaler/sales-orders
POST   /api/v1/wholesaler/inventory/transfers

GET    /api/v1/keifi/trades
POST   /api/v1/keifi/trades
POST   /api/v1/keifi/trades/:id/confirm-delivery

GET    /api/v1/retailer/dashboard
POST   /api/v1/retailer/pos/sales
POST   /api/v1/retailer/repairs

GET    /api/v1/consumer/listings
GET    /api/v1/consumer/sellers/:slug
POST   /api/v1/consumer/inquiries

GET    /api/v1/platform/organizations
GET    /api/v1/platform/subscriptions
POST   /api/v1/platform/plans
```

Endpointهای نمونه الزام‌آور برای semantics هستند؛ نام دقیق resource در OpenAPI و ADR تثبیت شود.

## 2. Request/Response

Success:

```json
{
  "data": {},
  "meta": {
    "requestId": "uuid",
    "page": null
  }
}
```

Error:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid.",
    "details": [{ "field": "weightG", "code": "OUT_OF_RANGE" }],
    "requestId": "uuid"
  }
}
```

- message برای API عمومی انگلیسی یا code-stable باشد؛ UI با locale آن را ترجمه کند.
- جزئیات حساس یا stack trace به client بازنگردد.
- status code معنایی: 400 malformed، 401 unauthenticated، 403 forbidden، 404 missing/hidden، 409 conflict، 422 domain validation، 429 throttled، 500 generic.
- list: `cursor`, `limit`, `sort`, `filter` allowlisted.
- max page size قابل تنظیم و محدود.
- `Idempotency-Key` برای create/payment/import/ledger/trade commands.
- `If-Match` یا `version` برای update هم‌زمان.
- `X-Request-Id` یا trace context برای correlation.

## 3. Authentication

- روش اول ثبت‌نام/ورود: شماره موبایل ایران با OTP.
- شماره را با parser معتبر به E.164 normalize کن؛ `09...` و `+989...` نباید دو user بسازند.
- OTP با CSPRNG تولید و hash شود؛ زمان انقضا کوتاه و حداکثر تلاش محدود.
- ارسال مجدد، verify و request rate limit داشته باشند.
- session با refresh token rotation و reuse detection.
- refresh token در cookie `HttpOnly`, `Secure`, `SameSite` مناسب ذخیره شود؛ CSRF protection برای cookie-based mutation.
- Access token کوتاه‌عمر یا session token server-side؛ secret در localStorage ذخیره نشود.
- امکان revoke یک نشست و همه نشست‌ها.
- optional password/passkey/TOTP فقط بعد از طراحی threat model؛ OTP تنها عامل برای عملیات حساس نیست و re-authentication لازم است.
- شماره موبایل تنها مدرک هویت حقوقی سازمان محسوب نشود.

## 4. Authorization

مدل ترکیبی RBAC + ABAC:
- User هویت شخص است.
- Membership اتصال کاربر به Organization است.
- Role template permissionهای پایه را تعیین می‌کند.
- Scope می‌تواند organization، branch، warehouse یا owned resource باشد.
- Policy تصمیم نهایی را بر اساس actor، membership، resource owner، relationship consent، subscription entitlement و resource state می‌گیرد.

قواعد:
- `organizationId` از session active membership و server-side context resolve شود؛ header/body/query به‌تنهایی معتبر نیست.
- هر درخواست سازمانی باید membership فعال داشته باشد.
- هر query و mutation tenant-scoped باشد.
- دسترسی support/admin از مسیر عادی tenant جدا و auditشده باشد.
- UI PermissionGate فقط برای تجربه کاربر است؛ API همیشه مجدداً مجوز را بررسی کند.
- دسترسی بین دو سازمان به رابطه، نوع داده، scope و consent فعال وابسته است.
- default deny.

## 5. Multi-Tenant Isolation

- همه رکوردهای سازمانی دارای `organization_id` هستند.
- tenant context در middleware احراز شده و در AsyncLocalStorage/Request Context قرار می‌گیرد.
- Repositoryهای tenant-aware بدون context اجرا نشوند.
- `SET LOCAL app.current_organization_id = ...` داخل transaction برای RLS.
- connection pool نباید tenant context را بین requestها نشت دهد؛ SET LOCAL در transaction و reset تضمین شود.
- Platform admin bypass مجزا، با role دیتابیس حداقلی و service boundary مستقل.
- تست cross-tenant برای هر resource حساس و تمام APIهای اصلی.

## 6. Security Controls

- OWASP ASVS سطح متناسب با SaaS تجاری و OWASP API Security Top 10 به‌عنوان checklist.
- HTTPS اجباری؛ HSTS در production.
- Content Security Policy، secure headers و CORS allowlist دقیق.
- SQL parameterized؛ هیچ query با string interpolation داده کاربر ساخته نشود.
- XSS: output encoding، sanitize rich text، file preview در sandbox.
- CSRF برای cookie sessions.
- SSRF: URL واردشده از کاربر برای fetch سرور ممنوع مگر allowlist و egress control.
- upload: size/type allowlist، file signature validation، malware scanning hook، object private، signed URL کوتاه‌عمر.
- rate limit برای OTP، login، search، import، export و API عمومی.
- secret manager/env؛ secrets داخل git، frontend build یا log ممنوع.
- dependency scanning، SAST، secret scanning و container scanning در CI.
- audit log append-only و خارج از دسترس کاربران tenant برای حذف/ویرایش.
- encrypt in transit و at rest؛ فیلد حساس با envelope/field encryption.
- backup encryption و restore test.
- عدم ذخیره PAN/CVV کارت بانکی؛ پرداخت اشتراک از درگاه دارای token/reference باشد.

## 7. Audit

برای اقدامات مهم ثبت شود:
- actor user، organization، role/scope.
- action، resource type/id، timestamp، request/correlation ID.
- before/after diff حداقلی و masking داده حساس.
- source IP mask یا سیاست نگهداری متناسب.
- reason برای adjustment، reversal، export، role change، support access.

Audit event را با business transaction در outbox یا audit table قابل اطمینان ثبت کن. کاربر عادی نتواند audit را حذف یا دستکاری کند.

## 8. API Security و Operational Behavior

- timeoutهای outbound صریح؛ retry فقط برای عملیات idempotent.
- circuit breaker برای Provider خارجی.
- request body و upload limit.
- schema validation و response serialization.
- error mapping مرکزی.
- pagination و search limit برای جلوگیری از data exfiltration.
- export حجیم به background job و download URL کوتاه‌عمر.
- endpoint عمومی Consumer فقط projectionهای public listing را بخواند؛ مستقیم به private catalog query نکند.
- platform admin endpointها namespace و policy جدا دارند.

## 9. CORS و Hostها

- hostnameهای frontend از env/config ثبت شوند.
- CORS فقط originهای فعال همان محیط را بپذیرد.
- cookie domain تا جای ممکن host-only؛ اگر session بین subdomain لازم شد، threat model و CSRF دقیق تعریف شود.
- API route segmentation امنیت نیست؛ session و permission باید هر بار کنترل شوند.
- در staging/prod debug route، Swagger public و fake provider خاموش باشد.

## 10. Security Acceptance

- tenant A با تغییر organization ID در body/path/query نتواند به داده tenant B دسترسی یابد.
- user بدون membership نتواند endpoint صنف را اجرا کند.
- user در اپ تولیدکننده نباید صرفاً با تغییر URL دسترسی بنکدار بگیرد.
- refresh token قدیمی پس از rotation قابل استفاده نباشد.
- OTP پس از استفاده مجدد پذیرفته نشود.
- upload اجرایی/نامعتبر رد و دسترسی فایل private باشد.
- CORS origin ناشناس رد شود.
- rate limit در endpointهای حساس فعال باشد.
- audit actionهای حساس ایجاد و قابل گزارش‌گیری باشد.
