# ADR-018: Search and Index Strategy

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

جست‌وجوی کاتالوگ/اسناد در v1 باید بدون موتور خارجی جواب بدهد.

## Decision Drivers

- بدون وابستگی عملیاتی جدید در v1.
- projection عمومی/خصوصی جدا.
- مسیر مهاجرت به موتور جست‌وجو باز.

## Options Considered

- Elasticsearch از روز اول (رد: هزینه v1).
- راهبرد DB-backed با ایندکس هدفمند (انتخاب).

## Decision

جست‌وجو روی DB با ایندکس‌های per-table؛ کاتالوگ عمومی فقط projection عمومی را
می‌گردد. قرارداد search در ports هر کانتکست است تا موتور بعدی جایگزین شود.

## Consequences

- latency جست‌وجو تابع ایندکس‌های تعریف‌شده در migrationهاست.

## Security / Data / Migration Impact

- جست‌وجوی عمومی هرگز private را برنمی‌گرداند (assertPublicSafe).

## Rollback or Evolution Path

افزودن موتور خارجی = پیاده‌سازی همان ports + sync.

## References

- jewelry-platform-spec/ARCHITECTURE.md
