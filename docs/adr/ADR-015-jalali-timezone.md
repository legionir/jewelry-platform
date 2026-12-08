# ADR-015: Jalali Calendar and Timezone Strategy

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

کاربر ایرانی تاریخ شمسی و timezone تهران می‌خواهد؛ سرور باید UTC بماند.

## Decision Drivers

- ذخیره UTC، نمایش Asia/Tehran.
- تاریخ تجاری (business date) جدا از timestamp فنی.
- اعداد/مبالغ/وزن فارسی.

## Options Considered

- ذخیره local time (رد: DST و باگ مقایسه).
- UTC در backend + Jalali در نمایش (انتخاب).

## Decision

time فنی UTC؛ business date با timezone سازمانی؛ packages/formatting تاریخ/
عدد/پول/وزن فارسی-شمسی می‌دهد.

## Consequences

- هیچ timestamp نمایشی در DB ذخیره نمی‌شود.

## Security / Data / Migration Impact

- fiscal year بر اساس business date تهران بسته می‌شود.

## Rollback or Evolution Path

تغییر locale = لایه formatting، نه داده.

## References

- jewelry-platform-spec/SUBSCRIPTIONS_AND_IRAN.md, DESIGN_SYSTEM.md
