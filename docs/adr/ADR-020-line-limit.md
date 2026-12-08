# ADR-020: File Line-Limit Enforcement

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

فایل‌های بزرگ مرور و نگهداری را سخت می‌کنند؛ spec سقف ۶۰۰ خط گذاشته است.

## Decision Drivers

- اجرای خودکار در CI، نه توصیه شفاهی.
- استثنای مشخص برای تولیدشده‌ها و lockfileها.
- تفکیک تایپ‌های DB نمونه موفق این سیاست است.

## Options Considered

- بدون سقف (رد).
- سقف ۶۰۰ با tools/check-file-lines.mjs در CI و self-test (انتخاب).

## Decision

هر فایل دست‌نویس حداکثر ۶۰۰ خط؛ ابزار در CI اجرا می‌شود و ابزار خودش
self-test دارد. schema.ts به tables/*.ts شکسته شد تا همین سقف رعایت شود.

## Consequences

- PR با فایل بلند fail می‌شود؛ تفکیک از ابتدا طراحی می‌شود.

## Security / Data / Migration Impact

- بی‌اثر.

## Rollback or Evolution Path

تغییر سقف فقط با ADR جدید.

## References

- jewelry-platform-spec/README.md
