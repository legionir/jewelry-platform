# ADR-006: Kysely and Transaction Abstraction

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

دسترسی تایپ‌سیف به PostgreSQL با transaction صریح و migration قابل‌تکرار لازم است.

## Decision Drivers

- تایپ end-to-end از جدول تا query.
- migration سبک بدون ORM سنگین.
- تست SQL بدون دیتابیس واقعی.

## Options Considered

- Prisma/TypeORM (رد: magic و migration جدا از SQL ذهنی تیم).
- pg خام (رد: بدون تایپ).
- Kysely + runner دست‌ساز + جدول schema_migrations (انتخاب).

## Decision

Kysely با PostgresDialect، runner با جدول schema_migrations (applied/skipped)،
هر migration در transaction مستقل، DDL با IF NOT EXISTS. تست‌ها با درایور
مجازی compile را تأیید می‌کنند.

## Consequences

- تغییر تایپ Database بدون migration معنا ندارد (tsc هر دو را می‌بیند).

## Security / Data / Migration Impact

- ترتیب migrationها در index.ts همان ترتیب تحول اسکیماست.

## Rollback or Evolution Path

migration معکوس جدا (تا امروز نیاز نشده؛ DDLها additive نوشته شده‌اند).

## References

- jewelry-platform-spec/ARCHITECTURE.md
