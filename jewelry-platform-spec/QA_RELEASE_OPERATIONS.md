# QA, Release & Operations

## 1. Quality Strategy

کیفیت فقط با build موفق سنجیده نمی‌شود. تست باید invariantهای دامنه، امنیت tenant، صحت محاسبات مالی/وزنی و گردش کارهای کامل را پوشش دهد.

### Test Pyramid

1. Domain unit tests: Entity، Value Object، Policy، State Machine و calculations.
2. Application tests: Use Case، authorization، transaction boundary و idempotency.
3. Infrastructure integration: PostgreSQL واقعی/Testcontainer، Redis، object storage fake و migration.
4. API contract tests: schema، status، authorization و OpenAPI.
5. Frontend component tests: stateها، form validation، keyboard و RTL.
6. E2E: Playwright برای مسیرهای واقعی هر persona.
7. Security tests: tenant isolation، access control، rate limit، upload و session.
8. Performance tests: list، search، import، ledger، report و concurrent writes.

## 2. Domain Invariant Test Cases

### Money/Financial
- جمع debit/credit posted journal همیشه برابر.
- journal در fiscal period بسته رد شود.
- posted document و journal immutable.
- reversal دقیق و قابل trace.
- idempotency از duplicate posting جلوگیری کند.
- مبلغ ریالی در مرز API/DB/Export دقیق بماند.

### Gold/Weight
- انتقال بین حساب‌ها fine-gold-equivalent را حفظ کند.
- conversion فقط با input/output/assay و variance.
- weight منفی و fineness نامعتبر طبق policy رد شود.
- repeated command duplicate movement نسازد.
- ledger cache از movement rebuildپذیر باشد.
- inventory physical و ownership از هم تفکیک شوند.

### Tenant/Security
- دسترسی کاربر A به سازمان B در list/detail/export/search رد شود.
- تغییر ID در URL/body باعث IDOR نشود.
- relationship بدون consent داده را افشا نکند.
- revoke membership/consent در request بعدی اثر کند.
- platform support access audit و expiry داشته باشد.

### Trade/Order
- status transition نامعتبر رد شود.
- جزئی تحویل‌شده از remaining کم کند.
- duplicate webhook/order submission idempotent باشد.
- دوطرف سندهای مستقل داشته باشند.
- public projection با تغییر private field تغییر نکند.

### Import
- dry-run هیچ write ندارد.
- import duplicate safe.
- invalid row quarantined.
- aggregate totals reconcile.
- retry batch committed دوباره سند نسازد.

## 3. E2E Critical Journeys

1. Manufacturer: create organization → configure product → create production order → issue metal to karigar → record return/output/scrap → QC → finished stock.
2. Manufacturer/Wholesaler: establish relationship → share catalog → wholesale order → accept → ship partial → receive → reconcile → close.
3. Keifi: create trade agreement → confirm both parties → physical delivery confirmation → ledger movement → financial settlement separately.
4. Retailer: receive purchase → stock → POS sale → issue invoice → return partial → reconcile.
5. Consumer: browse public listing → filter city/product → send inquiry → seller receives notification.
6. Migration: upload CSV/XLSX → mapping → dry-run → validate → commit → reconcile.
7. Subscription: trial → subscribe → Fake Gateway success → renewal → failed payment → grace/suspend → export/renew.
8. Access: user has two orgs; switching contexts does not leak data or permission.

## 4. Frontend QA

- هر اپ جداگانه build، route smoke test و E2E.
- تست تمام صفحات با RTL و viewportهای 360px، 768px، 1024px و 1440px.
- light/dark theme visual snapshots.
- keyboard-only و focus trap برای modal/drawer.
- axe checks و contrast checks.
- form: required، invalid، server error، unsaved changes و loading.
- table: empty/loading/error/large dataset/pagination/filter/sort.
- فارسی/عربی/لاتین mixed text و شماره سند تست شود.
- اعداد فارسی/لاتین و تاریخ Jalali leap year تست شوند.

## 5. Performance Targets

این baselineها را در load test کنترل کن و در صورت محدودیت محیط، نتیجه واقعی را گزارش بده؛ اعداد زیر SLO هدف هستند، نه ادعای عملکرد تأییدنشده:
- API read معمولی p95 کمتر از 400ms در dataset benchmark.
- API command معمولی p95 کمتر از 700ms بدون provider خارجی.
- صفحه dashboard اصلی p75 کمتر از 2.5s در شبکه/دستگاه مرجع.
- سرچ عمومی p95 کمتر از 800ms در dataset benchmark.
- import سنگین در background؛ request upload فقط job را ایجاد کند.
- queryهای لیست با pagination و index؛ N+1 query ممنوع.
- هیچ endpoint synchronous کار طولانی export/report/import را اجرا نکند.

هر benchmark باید dataset، concurrency، hardware، cache state، duration و نتیجه را ثبت کند.

## 6. Logging & Observability

- JSON structured logs با `requestId`, `traceId`, `organizationId` (شناسه غیرحساس)، `actorId` و context.
- PII، OTP، credential، financial details و document content در log ممنوع.
- metrics: request rate/error/latency، queue depth، job failures، DB pool, slow query، storage errors، subscription states، import outcomes.
- tracing برای HTTP → Application → DB/Queue/Provider.
- alert برای elevated error، queue stuck، DB saturation، backup failure، certificate expiry و provider failure.
- health endpoint با live/readiness جدا؛ readiness شامل DB/queue dependencies ضروری باشد.

## 7. Background Jobs

- job id، tenant، correlation، idempotency، attempts، last error و status داشته باشد.
- exponential backoff با jitter و dead-letter policy.
- job handler کوتاه و chunked؛ lock/lease برای duplicate workers.
- replay دستی فقط با permission و audit.
- هیچ job شکست‌خورده‌ای بدون مشاهده/alert رها نشود.
- jobها داده sensitive را به queue payload کامل کپی نکنند؛ فقط resource refs.

## 8. Backup & Disaster Recovery

- PostgreSQL automated backup و WAL/PITR طبق زیرساخت.
- object storage versioning/backup.
- backup encryption و access separation.
- backup retention policy قابل تنظیم و مطابق قرارداد/قانون.
- حداقل ماهانه restore drill در staging؛ قبل از release major نیز restore test.
- RPO و RTO واقعی با ظرفیت زیرساخت اندازه‌گیری و مستند شوند؛ مقدار فرضی به مشتری وعده داده نشود.
- backup tenant-specific export جای backup کل سیستم را نمی‌گیرد.

## 9. Deployment

- container image immutable و non-root.
- secrets فقط از secret manager/environment injection.
- production compose برای محیط کوچک ممکن؛ production orchestration براساس ظرفیت انتخاب شود.
- reverse proxy TLS، HSTS، gzip/brotli و upload limits.
- API، worker و appهای Angular به‌صورت artifacts مستقل.
- migration در job کنترل‌شده قبل از rollout؛ migration backward-compatible برای rolling deploy.
- blue/green یا rolling release با health checks.
- feature flags برای rollout محدود و rollback سطح قابلیت.
- static frontend cache با content hash؛ API cache فقط برای public projection مجاز.

## 10. CI/CD Gates

هر Pull Request:
- frozen install.
- formatting/lint.
- TypeScript typecheck.
- unit/integration tests.
- line-limit check.
- OpenAPI validation and breaking-change check.
- migration lint/test.
- dependency/security scan.
- Angular build for impacted apps.
- API build.
- E2E critical smoke on merge/main.

هر release:
- full regression.
- migration rehearsal.
- container scan.
- backup verification.
- release notes.
- runbook and rollback plan.

## 11. Documentation Required

- local setup.
- environment variables.
- architecture and context map.
- database schema and migration process.
- API/OpenAPI.
- Design System usage.
- per-app user guide.
- roles/permissions matrix.
- subscription and entitlement rules.
- import adapters and migration guide.
- accounting/gold ledger invariants.
- security and privacy policy draft.
- backup/restore and incident response runbooks.
- provider setup guides.

## 12. Incident Response

- severity levels: SEV1 (data/security/outage), SEV2 (major workflow), SEV3 (degraded feature), SEV4 (minor).
- incident timeline and owner.
- contain before cleanup; preserve audit/evidence.
- customer communication based on impact and contract.
- postmortem blameless with root cause, detection gap and corrective action.
- security incident includes credential rotation and affected tenant assessment.
