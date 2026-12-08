# ADR-007: Event Outbox/Inbox and Delivery Guarantees

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

رویدادهای بین‌کانتکستی نباید با خطای لحظه‌ای گم شوند؛ تحویل دوباره نباید اثر دوباره بگذارد.

## Decision Drivers

- at-least-once بدون گم‌شدگی.
- idempotency در مصرف‌کننده.
- ترتیب انتشار قابل‌ردیابی.

## Options Considered

- انتشار مستقیم در use case (رد: گم‌شدگی روی خطا).
- صف خارجی از روز اول (رد: پیچیدگی عملیاتی v1).
- جدول outbox/inbox داخل همان transaction دامنه (انتخاب).

## Decision

رویداد داخل transaction دامنه در outbox_messages نوشته می‌شود؛ مصرف‌کننده با
inbox_messages و کلید idempotency دوباره‌پردازش را خنثی می‌کند. envelope کامل
(eventId/type/version/occurredAt/tenant/actor/correlation/causation) و retry با
backoff در P13.26 نهایی می‌شود.

## Consequences

- هیچ رویدادی بدون commit دامنه منتشر نمی‌شود.

## Security / Data / Migration Impact

- payload رویداد snapshot داده حساس نیست؛ فقط ارجاع + نسخه.

## Rollback or Evolution Path

مهاجرت به بروکر خارجی بدون تغییر قرارداد producer/consumer.

## References

- jewelry-platform-spec/ARCHITECTURE.md, API_AND_SECURITY.md
