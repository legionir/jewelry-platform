# ADR-001: Modular Monolith vs Microservices

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

نسخه اول باید سریع، تراکنش‌سازگار و قابل‌اجرا روی یک استک ساده باشد؛ استخراج
سرویس در آینده نباید با مرزهای دامنه تداخل کند.

## Decision Drivers

- تراکنش‌های چندکانتکستی (سفارش/دفتر/موجودی) سازگاری قوی می‌خواهند.
- تیم و عملیات کوچک؛ هزینه شبکه/استقرار میکروسرویس توجیه ندارد.
- مرزهای DDD باید از روز اول شفاف باشند تا استخراج بعدی ممکن شود.

## Options Considered

- Microservices از روز اول (رد: هزینه عملیاتی و سازگاری نهایی).
- Modular Monolith با مرز اجرایی (انتخاب).
- Monolith بدون مرز (رد: فرسایش مرزها در چند ماه).

## Decision

هسته بک‌اند Modular Monolith است: یک Fastify، کانتکست‌های جدا
(identity/organizations/billing/catalog/...) با لایه‌بندی
domain/application/infrastructure/presentation و قانون عدم import متقابل
(کنترل خودکار با check-context-boundaries).

## Consequences

- تراکنش واحد پایگاه‌داده برای سناریوهای چندکانتکستی.
- هر کانتکست مالک migration و repository خودش است.

## Security / Data / Migration Impact

- RLS و tenant context متمرکز در @jip/database.
- استخراج سرویس آینده نیازمند شکستن تراکنش‌های cross-context است.

## Rollback or Evolution Path

استخراج per-context وقتی یک کانتکست به مقیاس مستقل رسید؛ مرزها از قبل آماده‌اند.

## References

- jewelry-platform-spec/ARCHITECTURE.md, DELIVERY_PHASES.md
