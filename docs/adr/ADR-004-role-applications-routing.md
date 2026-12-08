# ADR-004: Separate Role Applications and Host Routing

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

هر صنف (تولیدکننده/بنکدار/کیفی/خرده‌فروش/مصرف‌کننده/ادمین) جریان کاری متفاوت دارد.

## Decision Drivers

- تجربه متفاوت هر نقش؛ انتشار مستقل UI.
- جداسازی مسیرهای API per-role برای اعمال entitlement.
- RTL و فارسی از روز اول.

## Options Considered

- تک SPA با نقش runtime (رد: باندل سنگین و نشت قابلیت).
- شش Angular مستقل + namespace مسیر per-role (انتخاب).

## Decision

شش اپ (consumer/keifi/manufacturer/platform-admin/retailer/wholesaler-web) با
مسیرهای /api/v1/<role>/...؛ enforcement نقش در application layer، نه فقط UI.

## Consequences

- Design System مشترک (packages/design-system-angular) ظاهر یکپارچه می‌دهد.
- تغییر API یک نقش بقیه را نمی‌شکند.

## Security / Data / Migration Impact

- catalog/private فقط projection داخلی؛ public هرگز_private leak نمی‌کند.

## Rollback or Evolution Path

ادغام دو نقش = ادغام route groupها؛ قرارداد API پایدار می‌ماند.

## References

- jewelry-platform-spec/APPLICATIONS.md, DESIGN_SYSTEM.md
