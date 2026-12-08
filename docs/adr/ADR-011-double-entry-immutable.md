# ADR-011: Financial Double-Entry Ledger and Immutable Posting

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

دفترداری دوبل با سند غیرقابل‌تغییر پس از پست، مبنای اعتماد حسابداری است.

## Decision Drivers

- تساوی همیشگی debit=credit.
- ممنوعیت تغییر سند posted.
- اصلاح فقط با سند معکوس.

## Options Considered

- تک‌ستونه ساده (رد: غیراستاندارد).
- دوبل با journal_entries/journal_lines و وضعیت draft/posted (انتخاب).

## Decision

هر رویداد مالی journal_entry با lineهای متوازن می‌سازد؛ posted immutable است و
reversal_of_id زنجیره اصلاح را نگه می‌دارد. دوره مالی/بستن سال در fiscal_periods.

## Consequences

- trial balance همیشه متوازن است (تست acceptance).

## Security / Data / Migration Impact

- append-only عملاً؛ update روی posted در پورت repository وجود ندارد.

## Rollback or Evolution Path

بدون بازگشت.

## References

- jewelry-platform-spec/GOLD_AND_ACCOUNTING.md
