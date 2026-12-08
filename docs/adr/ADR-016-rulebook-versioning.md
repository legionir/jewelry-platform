# ADR-016: Compliance Rulebook Versioning

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

قواعد قانونی/مالیاتی تغییر می‌کنند؛ گذشته باید با قاعده زمان خودش تفسیر شود.

## Decision Drivers

- immutability نسخه‌ها.
- فعال‌سازی با effective_from، نه بازنویسی.
- عیار مجاز و نرخ‌ها از rulebook، نه کد.

## Options Considered

- قاعده جاری تنها (رد: گذشته تحریف می‌شود).
- نسخه immutable + فعال‌سازی زمانی (انتخاب).

## Decision

rulebook_versions با status draft/active/superseded؛ آداپترهای واقعی (مالیات/
پرداخت/نرخ) factory محیطی دارند و پاسخ‌ها snapshot می‌مانند.

## Consequences

- فاکتور قدیمی همیشه با rule نسخه خودش قابل‌بازتولید است.

## Security / Data / Migration Impact

- خبر/منبع ثانویه به‌تنهایی قاعده فعال نمی‌کند (ثبت منبع رسمی لازم است).

## Rollback or Evolution Path

غیرفعال‌سازی نسخه = supersede، نه delete.

## References

- jewelry-platform-spec/REFERENCES_AND_ADRS.md
