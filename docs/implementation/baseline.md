# Baseline — Jewelry Industry Platform (JIP)

تاریخ تهیه: ۲۰۲۶-۱۲-۰۲

## 1. وضعیت مخزن

- مسیر ریشه: `files/`
- کنترل نسخه: **Git نصب نیست** (`'git' is not recognized`). مخزن initialize نشده است.
- Docker: **نصب نیست** (`where docker` نتیجه‌ای نداد).
- pnpm: نصب است (`C:\Users\Administrator\AppData\Local\pnpm\bin\pnpm`).

## 2. Inventory فایل‌های موجود

تنها محتوای مخزن بسته مستندات مشخصات است:

```
jewelry-platform-spec/
  ACCEPTANCE_SCENARIOS.md
  API_AND_SECURITY.md
  APPLICATIONS.md
  ARCHITECTURE.md
  DATA_MODEL.md
  DELIVERY_PHASES.md
  DESIGN_SYSTEM.md
  DOMAIN_WORKFLOWS.md
  GOLD_AND_ACCOUNTING.md
  IMPORT_MIGRATION.md
  MASTER_IMPLEMENTATION_PROMPT.md
  PERMISSIONS_MATRIX.md
  PRODUCT_SCOPE.md
  QA_RELEASE_OPERATIONS.md
  README.md
  REFERENCES_AND_ADRS.md
  SUBSCRIPTIONS_AND_IRAN.md
  tools/check-file-lines.mjs
```

- **کد پیاده‌سازی‌شده:** ندارد.
- **package.json / pnpm-workspace.yaml / tsconfig / eslint / CI / Docker Compose:** ندارد.
- **تست، build، lint، typecheck فعلی:** وجود ندارد؛ قابل اجرا نیست.
- **دیتابیس / migration:** ندارد.

## 3. Stack هدف (از ARCHITECTURE.md بخش 5)

| بخش | انتخاب هدف |
|---|---|
| Runtime | Node.js 26 LTS |
| Language | TypeScript strict |
| HTTP | Fastify 5 |
| Database | PostgreSQL |
| SQL | Kysely |
| Frontend | Angular 22 standalone |
| Styling | Bootstrap RTL + SCSS/CSS Design Tokens |
| Jobs | Redis + BullMQ |
| Files | S3-compatible / MinIO |
| Testing | Vitest/Jest + Testcontainers + Playwright |
| API Schema | OpenAPI 3.1 |
| Logging | Pino |
| Observability | OpenTelemetry + Prometheus |

## 4. وضعیت ابزار محیط فعلی

| ابزار | نسخه فعلی | هدف spec | وضعیت |
|---|---|---|---|
| Node.js | v24.13.0 | 26 LTS | ⚠️ ناسازگار نسخه اصلی |
| npm | 11.6.2 | — | موجود |
| pnpm | 12.14.0 | — | موجود |
| Git | — | لازم برای commit/CI | ❌ نصب نیست |
| Docker | — | لازم برای compose (PG/Redis/MinIO) | ❌ نصب نیست |

## 5. تعارض‌ها و Debtها

1. **تعارض نسخه Node:** spec نسخه 26 LTS را هدف گرفته اما محیط 24.13.0 دارد. باید در آغاز Phase 1 تصمیم ADR گرفته شود: یا ارتقای Node به 26، یا اجرای روی 24 با ثبت انحراف.
2. **نبود Git:** گام P0.4 (init + commit اولیه) و کل CI قابل اجرا نیست تا git نصب شود.
3. **نبود Docker:** compose stack (PostgreSQL/Redis/MinIO) و تست‌های Testcontainers در Phase 1/3 بدون Docker اجرا نمی‌شوند.
4. **نسخه‌های Angular/Node:** spec خودش تأکید می‌کند وضعیت LTS/Active باید در آغاز اجرای واقعی دوباره از منابع رسمی کنترل شود.
5. **credentialهای خارجی:** SMS، درگاه پرداخت، tax adapter، rate feed — همه باید با Fake Provider و Adapter contract پیش بروند.

## 6. نتیجه Phase 0

- هیچ تغییر مخرب یا حذف گسترده انجام نشده است.
- وضعیت فعلی build/test مستند شد: هیچ‌کدام وجود ندارد.
- inventory شامل frontend/backend/database/deployment/dependencies تهیه شد (همگی در حد spec، بدون پیاده‌سازی).
- scope و decisions با اسناد بسته هم‌خوان است.
