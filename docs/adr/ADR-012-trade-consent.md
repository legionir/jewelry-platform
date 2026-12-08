# ADR-012: Cross-Organization Trade References and Consent Model

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

سفارش B2B دو طرف (خریدار/تأمین‌کننده) دارد که هر کدام دفتر مستقل خودشان را می‌خواهند.

## Decision Drivers

- استقلال دفتر/سند هر طرف.
- status مشترک بدون افشای حساب داخلی.
- لغو رضایت آنی و قطع اشتراک داده.

## Options Considered

- دفتر مشترک (رد: نقض محرمانگی).
- سفارش آینه‌ای با source IDs + consent صریح (انتخاب).

## Decision

سفارش فروش آینه سفارش خرید است (source_purchase_order_id) با ledger مستقل هر
طرف؛ اشتراک داده فقط با consent فعال و revoke آنی. projection عمومی هرگز فیلد
private ندارد (تست assertPublicSafe).

## Consequences

- تغییر master قیمت اسناد گذشته را عوض نمی‌کند (snapshot).

## Security / Data / Migration Impact

- cross-tenant id فقط ارجاع است؛ خواندن همیشه با scope سازمان خودی.

## Rollback or Evolution Path

بدون بازگشت؛ قرارداد B2B است.

## References

- jewelry-platform-spec/DOMAIN_WORKFLOWS.md, API_AND_SECURITY.md
