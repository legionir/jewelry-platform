# ADR-002: Bounded Context and Schema Ownership

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

هر کانتکست دامنه داده خودش را دارد و مالکیت مبهم جدول‌ها باعث نشت منطق می‌شود.

## Decision Drivers

- مالکیت داده یکتا برای هر موجودیت.
- جلوگیری از joinهای پنهان بین کانتکست‌ها.
- مهاجرت مستقل اسکیما per-context.

## Options Considered

- یک اسکیمای مشترک با قرارداد شفاهی (رد: فرسایش).
- Schema مالک per-context با Database map یکپارچه Kysely (انتخاب).
- دیتابیس جدا per-context (رد: تراکنش cross-context از دست می‌رود).

## Decision

هر کانتکست migrationهای خودش (001 تا 023) و repository خودش را دارد؛
تایپ‌ها در packages/database/src/tables/*.ts متمرکز و از schema.ts export می‌شوند.
import متقابل infrastructure/presentation بین کانتکست‌ها ممنوع و با ابزار کنترل می‌شود.

## Consequences

- تغییر اسکیما همیشه با migration شماره‌دار و RLS همان کانتکست همراه است.
- تست‌ها می‌توانند repository هر کانتکست را جدا جایگزین کنند.

## Security / Data / Migration Impact

- RLS per-table در همان migration همان کانتکست تعریف می‌شود.

## Rollback or Evolution Path

انتقال یک کانتکست به دیتابیس جدا = انتقال migrationها + قطع تراکنش مشترک.

## References

- jewelry-platform-spec/ARCHITECTURE.md, DATA_MODEL.md
