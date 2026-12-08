# Spec Coverage Audit — 2026-12-08 (P13.24)

شاهد تطبیق بسته spec با پیاده‌سازی، برای شش حوزه ادعاشده مفقود:
sales / pricing / documents / reporting / consumer-discovery / platform_admin.

## روش اندازه‌گیری

- اسناد: 17 فایل md در jewelry-platform-spec (بدون tools/). شمار سرفصل‌ها با
  `findstr /s /r /c:"^#" jewelry-platform-spec\\*.md` = ‏368 سطر سرفصل.
- فایل‌های API: `dir /s /b apps\\api\\src | find /c /v ""` = ‏734 فایل.
- فایل‌های هر وب‌اپ: همین روش روی apps/<app>/src.
- تست‌ها: خروجی npx vitest run در apps/api (فول‌سویت سبز 57 فایل/484 تست).

## نتیجه: هیچ‌کدام مفقود نیستند

| حوزه | کانتکست API (فایل) | تست‌ها | route ثبت‌شده |
|---|---|---|---|
| sales (فروش عمده/سفارش/مرجوعی) | sales (20) | sales.test.ts (4) + sales.routes.test.ts (2) | registerSalesRoutes |
| pricing (لیست قیمت/snapshot) | pricing (16) | pricing.test.ts (2، شامل route) | registerPricingRoutes |
| documents (template/نسخه/فایل) | documents (19) | documents.test.ts (6) + documents.routes.test.ts (3) | registerDocumentsRoutes |
| reporting (export/job) | reporting (17) | reporting.test.ts (6) + reporting.routes.test.ts (3) | registerReportingRoutes |
| consumer-discovery (seller/inquiry) | consumer-discovery (20) | discovery.test.ts (6) + discovery.routes.test.ts (4) | registerDiscoveryRoutes |
| platform_admin (tenant/ticket/provider) | platform-admin (20) | platform-admin.test.ts (4) + platform-admin.routes.test.ts (4) | registerPlatformAdminRoutes |

همه شش کانتکست لایه‌بندی کامل DDD دارند
(domain/application/infrastructure/presentation + index.ts) و routeهایشان در
apps/api/src/routes/index.ts وایر شده‌اند. پوشش e2e هم برقرار است
(e2e.groups.test.ts: گروه‌های sales، compliance، discovery، platform-admin و ops).

## وب‌اپ‌ها (6 اپ، Angular مستقل)

| اپ | فایل src | بک‌اند متناظر |
|---|---|---|
| consumer-web | 36 | discovery routes |
| keifi-web | 28 | keifi routes (P13.18) |
| manufacturer-web | 55 | production routes (P13.19) |
| platform-admin-web | 49 | platform-admin routes (P13.19) |
| retailer-web | 34 | keifi/POS routes (P13.19) |
| wholesaler-web | 30 | procurement/sales routes (P13.18) |

## نگاشت به اسناد spec (سطح سند)

- APPLICATIONS.md: هر شش اپ وPersona متناظر.
- DOMAIN_WORKFLOWS.md: فروش عمده/خرده، کیفی، مرجوعی/تبدیل، تعمیر/سفارش.
- GOLD_AND_ACCOUNTING.md: قیمت‌گذاری/اسنپ‌شات روی وزن و عیار.
- API_AND_SECURITY.md: قرارداد routeها، tenant isolation، platform-key.
- DATA_MODEL.md: موجودیت‌های هر شش حوزه (در schema.ts و tables/*.ts).
- ACCEPTANCE_SCENARIOS.md + QA_RELEASE_OPERATIONS.md: سناریوهای e2e پوشش‌داده‌شده.
- DELIVERY_PHASES.md: فازهای 8/9/10 (پذیرش‌ها در docs/implementation موجود است).

## حکم

ادعای «مفقود بودن» شش حوزه رد می‌شود: کد، route، تست و وب‌اپ هر شش وجود دارد
و فول‌سویت سبز است. تنها بدهی واقعی، commit نبودن دایرکتوری‌های همین شش
کانتکست بود که با همین استپ انجام شد.
