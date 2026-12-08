# ADR-019: Deployment and Disaster Recovery

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

استقرار قابل‌تکرار و بازیابی اثبات‌شده (نه ادعایی) لازم است.

## Decision Drivers

- compose محلی PostgreSQL/Redis/MinIO.
- drill واقعی snapshot/restore.
- runbook عملیاتی.

## Options Considered

- استقرار دستی (رد).
- compose + health/readiness + runbook + drill دوره‌ای (انتخاب).

## Decision

docker-compose برای وابستگی‌ها؛ healthz/readyz؛ drill بازیابی (snapshot به
فایل JSON و restore در repo تازه) در dr.restore.test.ts سبز است.
runbookها در docs/runbooks.

## Consequences

- RLS روی PG واقعی و k6 لبه فعلاً deferred به pilot (ثبت‌شده در پذیرش فاز 13).

## Security / Data / Migration Impact

- بکاپ شامل schema_migrations برای ترتیب بازپخش.

## Rollback or Evolution Path

بازگشت نسخه = deploy تگ قبلی + اجرای migrationهای سازگار.

## References

- jewelry-platform-spec/QA_RELEASE_OPERATIONS.md, DELIVERY_PHASES.md
