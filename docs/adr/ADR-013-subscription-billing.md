# ADR-013: Subscription-Only Billing and Entitlements

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

درآمد پلتفرم فقط از اشتراک است؛ نه کمیسیون معامله.

## Decision Drivers

- state machine اشتراک (trial/grace/cancel/suspend/reactivate).
- enforcement سمت سرور، نه فقط UI.
- درگاه واقعی در آینده بدون تغییر دامنه.

## Options Considered

- کمیسیون معامله (رد: خلاف تصمیم محصول).
- اشتراک با entitlement در application layer (انتخاب).

## Decision

پلن/entitlement/fاکتور/پرداخت در کانتکست billing؛ enforceFeature/enforceLimit
در use caseها؛ callback درگاه idempotent؛ FakePaymentGateway برای v1.

## Consequences

- قطع اشتراک = قطع قابلیت در همان request بعدی.

## Security / Data / Migration Impact

- حدها و featureهای پلن snapshot داخل ردیف‌اند.

## Rollback or Evolution Path

افزودن درگاه واقعی = پیاده‌سازی interface PaymentGateway.

## References

- jewelry-platform-spec/SUBSCRIPTIONS_AND_IRAN.md
