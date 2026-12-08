# ADR-008: Monetary Precision (IRR Integer) and Display Toman

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

محاسبه پولی با float خطای گردکردن می‌سازد؛ نمایش باید ریال/تومان قابل‌انتخاب باشد.

## Decision Drivers

- صحت حسابداری (debit=credit دقیق).
- واحد پایه واحد: ریال integer.
- نمایش فارسی با جداکننده هزارگان.

## Options Considered

- float/decimal در کد (رد: خطای گردکردن).
- ریال integer (bigint) + نمایش تومان (انتخاب).

## Decision

مبالغ در DB با bigint و در کد با number صحیح (ریال)؛ formatMoneyPair در
packages/formatting نمایش ریال/تومان می‌دهد. هیچ نرخ/مبلغی در کد ثابت نیست.

## Consequences

- جمع‌ها همیشه دقیق‌اند؛ گردکردن فقط در لبه نمایش.

## Security / Data / Migration Impact

- price snapshot immutable است تا تغییر master گذشته را عوض نکند.

## Rollback or Evolution Path

بدون بازگشت؛ قرارداد پایه حسابداری است.

## References

- jewelry-platform-spec/GOLD_AND_ACCOUNTING.md, SUBSCRIPTIONS_AND_IRAN.md
