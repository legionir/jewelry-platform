# ADR-017: Object Storage, Encryption and Retention

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

فایل‌ها (فاکتور، مدارک، export) نیاز به دسترسی کنترل‌شده و نگهداری مشخص دارند.

## Decision Drivers

- لینک امضادار با انقضا به‌جای URL دائمی.
- اعتبارسنجی نوع و سقف حجم.
- پرچم محرمانگی و checksum.

## Options Considered

- لینک مستقیم دائمی (رد: نشت).
- signed URL با HMAC + whitelist پسوند + سقف 10MB (انتخاب).

## Decision

local-document-storage با امضای HMAC-SHA256 روی key:expires؛ MIME فقط
png/jpg/jpeg/pdf؛ checksum و idempotency_key ثبت می‌شود؛ فایل private هرگز در
projection عمومی نیست.

## Consequences

- لینک منقضی خودبه‌خود بی‌اثر می‌شود.

## Security / Data / Migration Impact

- retention: سند ثبت‌شده immutable؛ حذف فقط با سند اصلاحی دامنه‌ای.

## Rollback or Evolution Path

تعویض backend ذخیره‌سازی پشت interface فعلی.

## References

- jewelry-platform-spec/API_AND_SECURITY.md, QA_RELEASE_OPERATIONS.md
