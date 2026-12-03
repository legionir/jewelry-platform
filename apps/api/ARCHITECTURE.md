# apps/api — معماری Bounded Contextها

سرویس API بر پایه **Fastify** ساخته شده و منطق دامنه در **Bounded Context**های مجزا سازمان‌دهی شده است. هر context یک مرز مستقل با public API مشخص است.

## Contextها

| Context | مسئولیت |
| --- | --- |
| `identity` | کاربر، OTP، session، refresh rotation، JWT |
| `organizations` | سازمان، شعبه (location)، قابلیت (capability) |
| `memberships` | عضویت، دعوت (invitation)، نقش‌ها و مجوزها (RBAC) |
| `audit` | رویدادهای audit |
| `outbox` | پیام‌رسانی outbox/inbox |
| `shared` | types پایه، خطاهای دامنه، helperهای مشترک |

## لایه‌های هر context

```
contexts/<name>/
  domain/          entities، value objects، domain errors
  application/     use cases (commands/queries)، ports
  infrastructure/  repositoryهای Kysely، adapterها
  presentation/    route handlerهای Fastify
  index.ts         public API — تنها نقطه ورود مجاز برای contextهای دیگر
```

## قواعد مرز (Boundary Rules)

1. **فقط public API**: یک context مجاز است از context دیگر **فقط** از طریق `contexts/<Y>/index.ts` import کند.
2. **ممنوعیت import مستقیم از لایه‌های داخلی**: هیچ فایلی از `contexts/X/**` مجاز نیست از `contexts/Y/infrastructure/**` یا `contexts/Y/presentation/**` import کند وقتی `X ≠ Y`.
3. **importهای درون یک context آزادند**: `presentation` یک context می‌تواند مستقیماً `infrastructure` همان context را import کند (composition محلی).
4. **وابستگی به پکیج‌ها**: همه contextها می‌توانند از `@jip/database`، `@jip/formatting` و سایر پکیج‌های `packages/*` استفاده کنند.
5. **جهت وابستگی**: `presentation → application → domain`. لایه `domain` هیچ وابستگی به `infrastructure` یا `presentation` ندارد.
6. **خطاهای دامنه**: از `contexts/shared/domain/errors.ts` (از طریق `contexts/shared/index.ts`) استفاده می‌شود تا error handler سراسری بتواند `code` و `statusCode` را نگاشت کند.

## ابزارهای اعتبارسنجی مرز

- `node tools/check-context-boundaries.mjs .` — با regex بررسی می‌کند هیچ فایلی از `contexts/X/infrastructure` یا `contexts/X/presentation` توسط context دیگری import نشده باشد. خروجی غیرصفر یعنی تخلف.
- `node tools/check-file-lines.mjs .` — سقف ۶۰۰ خط برای هر فایل.
- `pnpm lint` — قواعد ESLint (در صورت نصب typescript-eslint، قواعد recommended فعال می‌شوند).

## افزودن context جدید

1. پوشه `contexts/<name>/` با چهار زیرپوشه `domain`، `application`، `infrastructure`، `presentation` بسازید.
2. فایل `index.ts` برای public API ایجاد کنید و فقط نمادهای عمومی را export کنید.
3. نام context را به آرایه `CONTEXTS` در `tools/check-context-boundaries.mjs` و به regex مرزی اضافه کنید.
