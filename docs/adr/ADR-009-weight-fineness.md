# ADR-009: Weight Precision and Fineness Representation

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

وزن طلا به دقت گرم با ۶ رقم اعشار و عیار استاندارد نیاز دارد.

## Decision Drivers

- NUMERIC(20,6) برای گرم؛ fineness بر مبنای 1000.
- عدم استفاده از float در مسیر وزن.
- اعتبارسنجی عیار مجاز از rulebook، نه ثابت کد.

## Options Considered

- float گرم (رد).
- رشته Decimal در کد + NUMERIC در DB (انتخاب).

## Decision

وزن به‌صورت رشته decimal (regex اعتبارسنجی) و در DB با NUMERIC؛ عیار عدد صحیح
0 تا 1000. مقادیر مجاز عیار از rulebook نسخه‌دار می‌آید.

## Consequences

- fine-gold-equivalent همیشه از همین دو مقدار مشتق می‌شود.

## Security / Data / Migration Impact

- تغییر قاعده عیار = نسخه rulebook جدید، نه تغییر کد.

## Rollback or Evolution Path

بدون بازگشت؛ قرارداد پایه دفتر وزنی است.

## References

- jewelry-platform-spec/GOLD_AND_ACCOUNTING.md, DATA_MODEL.md
