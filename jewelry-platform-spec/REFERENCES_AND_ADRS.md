# Reference Register & Initial ADR Checklist

## 1. Reference Register

این فهرست منابع شروع بررسی است؛ ایجنت باید قبل از تثبیت نسخه‌ها/قوانین، وضعیت جاری را از منبع رسمی بازبینی و نسخه/date را ثبت کند.

### Technology

- Node.js Release Schedule: https://github.com/nodejs/Release
- Node.js release schedule announcement: https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule
- Angular release/support policy: https://angular.dev/reference/releases
- Angular compatibility matrix: https://angular.dev/reference/versions
- OWASP Application Security Verification Standard: https://owasp.org/www-project-application-security-verification-standard/
- OWASP API Security Top 10: https://owasp.org/www-project-api-security/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- OpenAPI Specification: https://spec.openapis.org/oas/latest.html
- PostgreSQL Documentation: https://www.postgresql.org/docs/

### Iran / Legal / Compliance

- سازمان امور مالیاتی ایران: https://www.tax.gov.ir/
- درگاه ملی خدمات مالیاتی: https://my.tax.gov.ir/
- روزنامه رسمی جمهوری اسلامی ایران: https://www.rrk.ir/
- مرکز پژوهش‌های مجلس / قوانین و مقررات: https://rc.majlis.ir/
- سازمان ملی استاندارد ایران: https://www.inso.gov.ir/
- گزارش خبری درباره تکالیف مالیاتی صنف طلا و اشاره به ماده ۲۶ و تفکیک ارزش اجزای فاکتور، منتشرشده در ۱۴۰۵/۰۲/۲۲: https://tasnimnews.ir/fa/news/1405/02/22/3589127/
- گزارش خبری درباره استاندارد ۲۱۳۲ و کد شناسایی/عیار مصنوعات، منتشرشده در ۱۴۰۵/۰۷/۱۱: https://www.tasnimnews.ir/fa/news/1405/07/11/3712518/

### Snapshot at specification date

تاریخ مبنا: ۲ دسامبر ۲۰۲۶. مستندات بررسی‌شده Node.js خط 26 را در برنامه رسمی LTS نشان می‌دهند و مستندات Angular نسخه 22 را Active معرفی می‌کنند. این اطلاعات snapshot است؛ هنگام آغاز اجرا دوباره بررسی شود:

- https://github.com/nodejs/Release
- https://angular.dev/reference/releases
- https://angular.dev/reference/versions

قواعد مالیاتی/استانداردی از خبر یا منبع ثانویه به‌تنهایی فعال نشوند. منبع رسمی، متن جاری و تاریخ اجرا باید ثبت شود.

## 2. ADR Checklist

برای تصمیم‌های زیر ADR ثبت کن:

1. Modular Monolith vs Microservices.
2. Bounded Context and schema ownership.
3. Multi-tenant model and RLS.
4. Separate role applications and host routing.
5. Angular/Node exact versions and support policy.
6. Kysely and transaction abstraction.
7. Event outbox/inbox and delivery guarantees.
8. Monetary precision (IRR integer) and display Toman.
9. Weight precision and fineness representation.
10. Gold ledger fine-gold-equivalent invariant.
11. Financial double-entry ledger and immutable posting.
12. Cross-organization trade references and consent model.
13. Subscription-only billing and entitlements.
14. Import adapter strategy and historical data policy.
15. Jalali calendar and timezone strategy.
16. Compliance rulebook versioning.
17. Object storage, encryption and retention.
18. Search/index strategy.
19. Deployment and disaster recovery.
20. File line-limit enforcement.

## 3. ADR Template

```md
# ADR-NNN: <Title>

- Status: Proposed | Accepted | Superseded
- Date: YYYY-MM-DD
- Owners: Engineering

## Context

## Decision Drivers

## Options Considered

## Decision

## Consequences

## Security / Data / Migration Impact

## Rollback or Evolution Path

## References
```
