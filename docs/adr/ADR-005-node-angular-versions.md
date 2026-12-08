# ADR-005: Angular/Node Exact Versions and Support Policy

- Status: Accepted
- Date: 2026-12-08
- Owners: Engineering

## Context

نسخه‌ها باید دقیق و قابل‌بازتولید باشند؛ LTS مبنای پشتیبانی است.

## Decision Drivers

- snapshot تاریخ 2026-12-02: Node خط 26 در LTS، Angular نسخه 22 Active.
- بازتولیدپذیری با lockfile و .nvmrc.

## Options Considered

- latest شناور (رد: ناپایدار در CI).
- پین دقیق + بازبینی دوره‌ای (انتخاب).

## Decision

Node 22 (‎.nvmrc) و Angular 22؛ pnpm + pnpm-lock.yaml. نسخه‌ها سالانه بازبینی و
در همین ADR ثبت می‌شود.

## Consequences

- CI روی نسخه ثابت اجرا می‌شود.

## Security / Data / Migration Impact

- ارتقا major = تست کامل + ثبت ADR جدید.

## Rollback or Evolution Path

پین قبلی در lockfile؛ بازگشت با revert.

## References

- jewelry-platform-spec/REFERENCES_AND_ADRS.md
