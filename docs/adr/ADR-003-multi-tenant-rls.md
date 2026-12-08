# ADR-003: Multi-Tenant Model and RLS

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

داده هر سازمان باید از سازمان دیگر ایزوله باشد؛ فراموشی فیلتر معادل نشت داده است.

## Decision Drivers

- Fail-closed: بدون context هیچ ردیفی دیده نشود.
- عدم نشت context بین requestها روی استخر اتصال.
- جدول‌های فرزند و platform استثناهای کنترل‌شده دارند.

## Options Considered

- فیلتر application-only (رد: فراموش‌شدنی).
- RLS با SET (سطح session) (رد: نشت بین requestها).
- RLS با SET LOCAL داخل transaction + AsyncLocalStorage (انتخاب).

## Decision

`withTenant` داخل transaction اعمال می‌شود؛ `enableOrgRls` برای جدول‌های
سازمان‌دار و `enableChildRls` (EXISTS روی والد) برای فرزندها. جدول‌های سطح
پلتفرم (plans/provider_records/admin_audit_entries) RLS ندارند و با
platform-key محافظت می‌شوند.

## Consequences

- هر query خارج tenant context صفر ردیف می‌دهد.
- تست SQL سیاست‌ها با درایور مجازی (rls.test.ts) بدون PostgreSQL واقعی.

## Security / Data / Migration Impact

- CURRENT_ORG از `current_setting(..., true)` با NULL fail-closed خوانده می‌شود.

## Rollback or Evolution Path

تغییر سیاست = migration جدید با DROP POLICY IF EXISTS (idempotent).

## References

- jewelry-platform-spec/API_AND_SECURITY.md, ARCHITECTURE.md
