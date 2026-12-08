# Delivery Roadmap — Phases, Outputs & Acceptance Criteria

## اجرای اجباری

فازها به ترتیب اجرا شوند. خروجی هر فاز قبل از شروع فاز بعد ثبت و معیارهای پذیرش آن تست شود. هر فاز شامل کد واقعی، تست، مستندات و گزارش تغییرات است. صرف ایجاد folder یا placeholder به معنی تحویل نیست.

## Phase 0 — Repository Discovery & Baseline

### Tasks
1. ساختار repo، branch، git status و فایل‌های موجود را بررسی کن.
2. stack و نسخه‌ها را از package/config واقعی استخراج کن.
3. build، test، lint و typecheck فعلی را اجرا و نتیجه را ثبت کن.
4. اسناد محصول و معماری این بسته را بخوان.
5. inventory فایل‌ها، ماژول‌ها، APIها، دیتابیس و featureهای موجود تولید کن.
6. تعارض‌ها و debtها را در `docs/implementation/baseline.md` ثبت کن.
7. برای پروژه جدید، baseline خالی و برنامه bootstrap تهیه کن.
8. قبل از حذف/rename فایل موجود، مصرف‌کننده‌ها و رفتار را بررسی کن؛ rewrite گسترده بدون ضرورت ممنوع.

### Outputs
- `baseline.md`
- `system-context.md`
- `risk-register.md`
- اولین ADRهای لازم

### Acceptance
- هیچ تغییر مخرب/حذف گسترده بدون گزارش انجام نشده باشد.
- وضعیت فعلی build/test مستند باشد.
- inventory شامل frontend، backend، database، deployment و dependencies باشد.
- scope و decisions با اسناد هم‌خوان باشند.

## Phase 1 — Monorepo, Tooling & Quality Gates

### Tasks
1. ایجاد pnpm workspace و root scripts.
2. تنظیم TypeScript strict، ESLint، Prettier، EditorConfig و import boundaries.
3. ایجاد apps و packages structure.
4. راه‌اندازی CI: install frozen lockfile، lint، typecheck، unit test، line limit، build.
5. ساخت `tools/check-file-lines.mjs` با exclusionهای محدود.
6. ساخت env validation با schema؛ fail-fast برای env اجباری.
7. Docker Compose برای PostgreSQL، Redis و MinIO.
8. ساخت health/readiness endpoints.
9. ساخت commit/branch conventions و ADR template.

### Outputs
- monorepo buildable.
- CI workflow.
- local compose stack.
- env.example کامل بدون secret.
- line limit gate.

### Acceptance
- `pnpm install --frozen-lockfile` موفق.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:lines`, `pnpm build` موفق.
- fresh developer setup طبق README قابل تکرار.
- یک fixture بالای ۶۰۰ خط line check را fail کند.

## Phase 2 — Design System & App Shells

### Tasks
1. tokens light/dark و typography فارسی را implement کن.
2. RTL root، date/number/money/weight formatting را پیاده کن.
3. shared Angular Design System را بساز.
4. کامپوننت‌های Foundation, Form, Navigation, Data, Feedback و Domain display را اضافه کن.
5. Storybook/component showcase بساز.
6. شش اپ Angular مستقل با route root و shell جدا ایجاد کن.
7. navigation هر اپ مطابق `APPLICATIONS.md` scaffold شود.
8. error/loading/empty/unauthorized state برای هر shell.
9. responsive desktop/tablet/mobile.

### Outputs
- design tokens package.
- design-system Angular library.
- شش build target جدا.
- showcase و visual test pages.

### Acceptance
- هر اپ به‌صورت مستقل build شود و dependency feature صنف دیگر نداشته باشد.
- RTL در صفحات اصلی، dialog، table، menu و form درست باشد.
- light/dark هر دو خوانا و contrast checked باشند.
- keyboard navigation و focus state در تمام کامپوننت‌های پایه کار کند.
- هیچ رنگ/spacing اصلی hard-coded در feature page نباشد؛ از token استفاده شود.

## Phase 3 — Backend Foundation, Identity & Organization

### Tasks
1. Fastify bootstrap و error/validation/logging/tracing.
2. PostgreSQL schema/migration runner و Kysely database layer.
3. Context folders با linter boundary.
4. Identity: OTP flow، session, refresh rotation, revoke.
5. Organization: create, profile, capability, location.
6. Membership/invite/roles/permissions.
7. tenant context و RLS.
8. audit/outbox/inbox foundation.
9. common API/OpenAPI.
10. API clients و auth guard در همه اپ‌ها.

### Outputs
- API قابل اجرا.
- identity/organization schema و use cases.
- OpenAPI docs.
- tenant-isolation test suite.

### Acceptance
- ثبت/ورود OTP با Fake SMS Provider و rate limit.
- یک user عضو چند سازمان با role متفاوت باشد.
- ایجاد/پذیرش/لغو invitation.
- API با membership فعال کار کند و بدون آن 403 دهد.
- cross-tenant integration test هیچ داده‌ای را نشت ندهد.
- refresh token rotation و revoke تست شود.

## Phase 4 — Subscription & Platform Administration

### Tasks
1. Plan, entitlement, subscription state machine.
2. Trial, renewal, grace, cancel, suspend, reactivate.
3. subscription invoice و payment SaaS.
4. Fake payment gateway و real adapter contract.
5. feature/limit enforcement در Application layer.
6. Admin UI مدیریت پلن، اشتراک و سازمان.
7. billing reports و audit.

### Outputs
- subscription domain کامل.
- platform admin billing pages.
- payment gateway interface.

### Acceptance
- تمام state transitionهای معتبر تست شوند و transition نامعتبر رد شود.
- plan limit در backend enforce شود؛ پنهان کردن دکمه در UI کافی نیست.
- پرداخت callback تکراری invoice را دوباره paid نکند.
- پرداخت subscription هیچ اثر روی Gold/Trade ledger نداشته باشد.
- لغو اشتراک داده را حذف نکند و export/read policy فعال بماند.

## Phase 5 — Shared Master Data, Documents & Network

### Tasks
1. party/contact، document storage، upload security.
2. catalog family/design/SKU/variant.
3. file/document attachment و permission.
4. business relationship invitation/accept/revoke.
5. consent-based data share.
6. public/private catalog projection.
7. notification infrastructure و Fake Provider.
8. search index strategy و database-backed initial search.

### Outputs
- master data contexts.
- organization network.
- private/public catalog separation.
- document service.

### Acceptance
- دو سازمان رابطه بسازند و consent محدود صادر کنند.
- لغو consent دسترسی بعدی را فوراً متوقف کند.
- private listing هرگز در consumer API ظاهر نشود.
- فایل private بدون signed URL معتبر قابل دریافت نباشد.
- User A داده Contact خصوصی سازمان B را نبیند.

## Phase 6 — Gold Ledger, Inventory & Financial Accounting

### Tasks
1. metal account و movement journal.
2. physical weight, fineness, fine-gold-equivalent.
3. transfer/issue/return/adjustment/reversal.
4. inventory warehouse/location/lot/reservation.
5. double-entry financial journal و chart of accounts.
6. party subledger، receipt/payment، cheque.
7. fiscal year/period closing.
8. reconciliation و balance projections.
9. audit/review workflow برای variance.
10. MoneyField/WeightField/PurityDisplay/PriceBreakdown UI.

### Outputs
- gold ledger engine.
- financial accounting engine.
- inventory engine.
- reports پایه.

### Acceptance
- مجموع debit/credit هر journal posted برابر باشد.
- انتقال وزنی عادی fine-gold-equivalent را حفظ کند.
- اجرای تکراری command movement duplicate نسازد.
- movement posted قابل update/delete نباشد.
- حساب با balance منفی طبق default policy block شود.
- reversal اثر معکوس مستند داشته باشد.
- decimal precision در round-trip API/DB/UI حفظ شود.

## Phase 7 — Manufacturer Application & Production

### Tasks
1. production order و link به sales demand.
2. BOM/routing version.
3. planning/capacity board.
4. work order/operation/job ticket.
5. karigar/contractor profiles and rates.
6. material issue/return و confirmation.
7. consumption/output/scrap/rework/QC.
8. finished inventory.
9. production costing و dashboards.
10. manufacturer app pages و permissions.

### Outputs
- تولیدکننده قابل استفاده end-to-end.
- workflow استادکار.
- گزارش تولید/کسر ساخت.

### Acceptance
- حداقل یک سناریوی تولید کامل از سفارش تا محصول نهایی در E2E.
- تحویل استادکار ledger movement ایجاد کند.
- اختلاف وزن بدون reason/approval قابل close نباشد.
- BOM snapshot مستقل از نسخه جاری باشد.
- finished goods فقط بعد از QC pass به available stock منتقل شود.
- هزینه تولید از داده واقعی/روش costing تعریف‌شده حاصل شود، نه عدد ثابت.

## Phase 8 — B2B Commerce & Wholesaler Application

### Tasks
1. quotation/RFQ و سفارش خرید.
2. پذیرش، change request و rejection.
3. فروش عمده و سفارش فروش.
4. receive/delivery جزئی، mismatch و return.
5. رزرو موجودی و قیمت اختصاصی مشتری.
6. trade reference و document matching.
7. wholesaler app pages و dashboards.
8. notification رویدادهای سفارش.

### Outputs
- B2B ordering flow.
- wholesaler app.
- linked document records.

### Acceptance
- تولیدکننده و بنکدار یک سفارش واقعی دوطرفه ایجاد و تکمیل کنند.
- هر طرف دفتر و سند مستقل داشته باشد.
- status مشترک بدون افشای حساب‌های داخلی طرفین.
- دریافت جزئی و مرجوعی با محاسبه باقی‌مانده صحیح.
- تغییر قیمت master اسناد قبلی را تغییر ندهد.

## Phase 9 — Keifi & Retailer Applications

### Tasks
1. configurable keifi trade templates.
2. weight/assay/delivery/confirmation flow.
3. retailer purchasing and stock receipt.
4. POS invoice, return, exchange.
5. repair/custom order workflows.
6. retailer public catalogue.
7. financial/gold views and role permissions.
8. reports and dashboards.

### Outputs
- keifi app.
- retailer app.
- cross-persona trade and stock flows.

### Acceptance
- توافق معامله بدون delivery تأییدشده موجودی فیزیکی را تغییر ندهد.
- اختلاف عیار/وزن در status مستقل ثبت شود.
- فروش POS، فاکتور، موجودی، دفتر مالی و دفتر وزنی را با reference صحیح به‌روزرسانی کند.
- مرجوعی به سند اصلی متصل و اثر آن قابل ردیابی باشد.
- template صنفی بدون fork کردن هسته قابل تنظیم باشد.

## Phase 10 — Consumer Discovery & Public Catalogue

### Tasks
1. public seller profile.
2. public product listing/search/category.
3. filters and pagination.
4. inquiry and contact consent.
5. consumer account/favorites.
6. reporting/moderation.
7. SEO metadata and public page performance.

### Outputs
- consumer web.
- public discovery API.
- seller/listing administration.

### Acceptance
- فقط داده صریحاً public‌شده قابل جست‌وجو باشد.
- unpublished/disabled seller فوراً از public API حذف شود.
- enquiry به سازمان صحیح برسد.
- هیچ قیمت/مانده/موجودی خصوصی افشا نشود.
- accessibility و mobile UX flow اصلی پاس شود.

## Phase 11 — Import & Migration Engine

### Tasks
1. CSV/XLSX intake و secure file handling.
2. adapter registry.
3. mapping wizard و transforms.
4. dry run/preview/row validation.
5. duplicate detection.
6. commit resumable batch.
7. opening balances و historical read-only import.
8. reconciliation report.
9. export استاندارد.
10. verified vendor format adapters به‌صورت جداگانه.

### Outputs
- import center.
- generic CSV/XLSX adapters.
- reconciliation and migration reports.

### Acceptance
- dry-run هیچ تغییر domain ایجاد نکند.
- import دوباره batch تکراری نسازد.
- اختلاف مانده/وزن گزارش و تأیید شود.
- batch بزرگ resumable و idempotent باشد.
- هیچ adapter نام تجاری را بدون fixture و golden test «پشتیبانی‌شده» معرفی نکند.

## Phase 12 — Compliance, Integrations & Reporting

### Tasks
1. Rulebook versioning و effective date.
2. invoice component breakdown.
3. tax/compliance adapter contract.
4. standard/manufacturer mark metadata.
5. SMS/payment/rate provider adapters.
6. advanced reporting/export jobs.
7. legal source register و compliance admin status.

### Outputs
- compliance domain.
- integrations framework.
- advanced reports.

### Acceptance
- هیچ tax rate یا rule متغیر hard-coded نباشد.
- هر محاسبه مالی snapshot rule version داشته باشد.
- adapter خارجی در نبود credential fake success نشان ندهد.
- rule بدون source/approval status از حالت production فعال نشود.
- خطای provider قابل retry و بدون duplicate posting باشد.

## Phase 13 — Hardening, Pilot & Production Readiness

### Tasks
1. security review و penetration test checklist.
2. performance/load test.
3. disaster recovery، backup/restore.
4. observability و alerting.
5. accessibility audit.
6. full regression E2E.
7. production deployment manifests.
8. tenant onboarding/upgrade/export runbooks.
9. pilot seed/demo data و آموزش.
10. release notes و rollback.

### Outputs
- production-ready images/config.
- operations runbooks.
- test report.
- pilot acceptance pack.

### Acceptance
- تمام تست‌ها و CI gates پاس.
- restore روی محیط ایزوله موفق و RPO/RTO ثبت‌شده باشد.
- هیچ critical/high security issue باز نماند.
- load test با targetهای تعریف‌شده در QA سند گزارش شود.
- تمام اپ‌ها جدا build و deploy شوند.
- هیچ credential/secret در artifact frontend یا repo وجود نداشته باشد.
- تمام ۶۰۰-line checks موفق.

## Phase Completion Report Template

برای هر فاز فایل `docs/implementation/phase-NN-report.md` بساز:

```md
# Phase NN Report
## Scope
## Decisions and ADRs
## Delivered Features
## Files/Modules Added or Changed
## Database Migrations
## API/OpenAPI Changes
## Tests Executed and Results
## Acceptance Criteria Checklist
## Known Limitations
## External Credentials or Legal Approvals Needed
## Rollback/Migration Notes
## Next Phase Readiness
```

فاز بعد فقط وقتی شروع شود که همه Acceptance Criteria آن فاز با شواهد تست یا demo تأیید شده باشد.
