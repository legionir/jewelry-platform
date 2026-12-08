# ADR-010: Gold Ledger Fine-Gold-Equivalent Invariant

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

موجودی واقعی طلا برحسب طلای خالص باید در هر حرکت حفظ شود.

## Decision Drivers

- جمع جبری fine_gold_equivalent روی حساب‌ها.
- append-only بودن دفتر حرکت فلز.
- مغایرت‌گیری دوره‌ای.

## Options Considered

- موجودی شناور بدون ژورنال (رد: غیرقابل‌حسابرسی).
- حرکت append-only با معادل طلای خالص هر ردیف (انتخاب).

## Decision

هر حرکت فلز fine_gold_equivalent_g دارد؛ موجودی از جمع حرکات محاسبه می‌شود، نه
فیلد جدا. پست منفی که موجودی را منفی کند مجاز نیست (بلاک در application).

## Consequences

- حسابرسی کامل زنجیره حرکات ممکن است.

## Security / Data / Migration Impact

- reversal با حرکت معکوس، نه update (append-only).

## Rollback or Evolution Path

بدون بازگشت؛ قلب دفتر وزنی است.

## References

- jewelry-platform-spec/GOLD_AND_ACCOUNTING.md
