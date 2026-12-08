# Architecture & Repository Rules

## 1. معماری کلان

نسخه اول یک **Modular Monolith** با مرزهای DDD است. این انتخاب سرعت توسعه، تراکنش‌های سازگار و سادگی عملیات را حفظ می‌کند، در عین حال مرزهای ماژول را برای استخراج احتمالی سرویس در آینده آماده می‌سازد.

### Bounded Contextها

- `identity`: کاربر، اعتبارنامه، نشست و احراز هویت.
- `organizations`: سازمان، شعبه، عضویت، دعوت، پروفایل صنفی و تنظیمات.
- `authorization`: نقش، permission، policy و دسترسی سطح سند.
- `subscriptions`: پلن، اشتراک، entitlement، صورتحساب اشتراک و پرداخت SaaS.
- `network`: رابطه تجاری، دعوت بین سازمانی، اعتماد و رضایت تبادل داده.
- `catalog`: خانواده کالا، طراحی، SKU، متغیر، رسانه و کاتالوگ منتشرشده.
- `pricing`: نرخ ورودی، فرمول، لیست قیمت، snapshot قیمت و rule نسخه‌دار.
- `procurement`: درخواست خرید، سفارش خرید، دریافت و مرجوعی خرید.
- `sales`: پیش‌فاکتور، سفارش فروش، رزرو، فاکتور، ارسال و مرجوعی فروش.
- `manufacturing`: BOM، routing، work order، job ticket، پیمانکار، مصرف، خروجی، ضایعات و QC.
- `inventory`: انبار، محل، موجودی کالا، رزرو، انتقال و شمارش.
- `gold_ledger`: حساب وزنی، گردش فلز، عیار، تبدیل، ذوب، assay و reconciliation.
- `financial_accounting`: سرفصل، سند روزنامه، دفتر کل، دریافت/پرداخت، چک و مانده.
- `crm`: طرف حساب، مخاطب، فعالیت و پیگیری.
- `documents`: فایل، پیوست، template و نسخه سند.
- `notifications`: پیام داخلی، SMS adapter، email adapter و template.
- `imports`: batch، source adapter، mapping، validation و reconciliation.
- `compliance`: rulebook، فیلدهای قانونی، صورتحساب الکترونیکی و adapterهای رسمی.
- `reporting`: projection، داشبورد و گزارش.
- `consumer_discovery`: فروشنده عمومی، محصول قابل نمایش، جست‌وجو و inquiry.
- `platform_admin`: مدیریت tenant، پلن، support، moderation و سلامت پلتفرم.

هر Context مالک داده و migration خود است. Schemaهای PostgreSQL به صورت جدا (`identity`, `organizations`, `manufacturing`, ...) ساخته شوند. نام دقیق schema مطابق نام context و یک‌دست باشد.

## 2. لایه‌بندی هر Context

نمونه:

```text
src/modules/manufacturing/
  domain/
    entities/
    value-objects/
    events/
    policies/
    errors/
    ports/
  application/
    commands/
    queries/
    dto/
    services/
    handlers/
  infrastructure/
    persistence/
    providers/
    mappers/
  presentation/
    http/
      manufacturer.routes.ts
      manufacturer.controller.ts
      manufacturer.schemas.ts
```

قواعد:
- Entity قواعد تغییر وضعیت و invariant خود را enforce کند.
- Value Object immutable باشد و در سازنده اعتبارسنجی شود.
- Domain Service فقط برای قاعده‌ای که به یک Entity تعلق طبیعی ندارد.
- Use Case یک هدف business مشخص داشته باشد و مرز تراکنش را تعیین کند.
- Repository فقط از Application/Domain Port تعریف‌شده پیاده‌سازی شود.
- Controller کوچک، stateless و بدون محاسبه دامنه باشد.
- DTO عمومی API را از Domain Entity جدا نگه دار.
- هر فایل یک مسئولیت و حداکثر ۶۰۰ خط.

## 3. تعامل بین Contextها

- برای query ساده از Application Query Port و Read Model استفاده کن.
- برای تغییر state Context دیگر، Use Case همان Context فراخوانی شود؛ نوشتن مستقیم در جدول آن Context ممنوع.
- رویدادها نام past-tense داشته باشند، مانند `SalesOrderAccepted`.
- Event envelope شامل `eventId`, `eventType`, `schemaVersion`, `occurredAt`, `tenantId`, `actorId`, `correlationId`, `causationId`, `payload` باشد.
- Outbox در همان transaction تغییر دامنه نوشته شود.
- Outbox publisher با retry و backoff، event را به queue بفرستد.
- Inbox با unique constraint روی consumer/eventId از اجرای دوباره جلوگیری کند.
- ترتیب رویداد برای aggregate با `aggregateVersion` کنترل شود.
- برای read modelهای cross-context eventual consistency قابل مشاهده باشد؛ UI باید آخرین زمان به‌روزرسانی را در صورت نیاز نشان دهد.

## 4. ساختار Monorepo

```text
/
  apps/
    api/
    worker/
    manufacturer-web/
    wholesaler-web/
    keifi-web/
    retailer-web/
    consumer-web/
    platform-admin-web/
  packages/
    contracts/
    design-tokens/
    design-system-angular/
    angular-api-client/
    domain-primitives/
    config/
    testing/
  database/
    migrations/
    seeds/
  tools/
    check-file-lines.mjs
    validate-openapi.mjs
  docs/
    product-spec/
    adr/
    architecture/
    implementation/
    compliance/
    runbooks/
  infra/
    docker/
    compose/
    proxy/
  .github/workflows/
  pnpm-workspace.yaml
  package.json
  pnpm-lock.yaml
  tsconfig.base.json
  eslint.config.js
  .editorconfig
```

Migrationها در عمل باید مالکیت Context داشته باشند؛ اگر پوشه مرکزی استفاده شد مسیر هر فایل شامل context و ترتیب اجرا باشد، مثلاً `database/migrations/manufacturing/`. ترجیح با migration runner context-aware است.

## 5. پشته فنی

| بخش | انتخاب |
|---|---|
| Runtime | Node.js 26 LTS یا LTS پشتیبانی‌شده در زمان اجرا |
| Language | TypeScript strict |
| HTTP | Fastify 5 |
| Database | PostgreSQL، نسخه پشتیبانی‌شده و security-patched |
| SQL | Kysely + SQL شفاف |
| Frontend | Angular 22 standalone |
| Styling | Bootstrap RTL پایه + SCSS/CSS Design Tokens |
| Accessibility/Overlay | Angular CDK |
| State | Angular Signals برای state محلی؛ RxJS برای async streams |
| Jobs | Redis + BullMQ |
| Files | S3-compatible storage؛ MinIO local |
| Testing | Vitest/Jest-compatible انتخاب با Angular toolchain، Testcontainers، Playwright |
| API Schema | OpenAPI 3.1، JSON Schema |
| Logging | Pino structured logging |
| Observability | OpenTelemetry، Prometheus-compatible metrics، centralized logs |

نسخه نهایی framework و پکیج‌ها را در زمان پیاده‌سازی با سازگاری رسمی چک و lock کن. Angular 22 طبق مستند رسمی در حال پشتیبانی فعال است و Node.js 26 در برنامه رسمی انتشار به LTS رسیده است؛ این وضعیت باید در آغاز اجرای واقعی دوباره کنترل شود.

## 6. قواعد دیتابیس و تراکنش

- PostgreSQL تنها منبع حقیقت عملیاتی است.
- همه جدول‌های داده سازمانی `id UUID`, `organization_id UUID`, `created_at`, `updated_at`, `created_by`, `version` یا فیلدهای لازم audit را داشته باشند.
- UUIDv7 در Application تولید شود؛ به ترتیب زمانی کمک می‌کند، اما کلید مجوز نیست.
- تمام unique constraintهای tenant-scoped شامل `organization_id` باشند.
- `numeric` یا integer برای وزن/پول؛ هرگز `float`/`double precision` برای مقادیر حسابداری.
- هر Use Case چندمرحله‌ای در transaction صریح اجرا شود.
- قفل‌گذاری برای تخصیص شماره سند، موجودی و aggregate version تعریف شود؛ deadlock با ترتیب ثابت lock و retry محدود مدیریت شود.
- از `SELECT ... FOR UPDATE` برای موجودی/مانده در عملیات حساس استفاده شود.
- optimistic concurrency با `version` برای فرم‌های هم‌زمان.
- pagination پیش‌فرض cursor برای datasetهای بزرگ؛ offset فقط در گزارش‌های کوچک.
- soft delete برای master data غیرمالی؛ سند posted حذف نمی‌شود.
- migration forward-only و دارای down strategy مستند باشد؛ rollback داده‌ای فقط با برنامه explicit.

## 7. ساختار Frontend

هر اپ Angular جداگانه build/deploy می‌شود، اما design system و API client مشترک دارد. هر اپ shell و routing مستقل خود را دارد.

```text
apps/manufacturer-web/src/app/
  app.config.ts
  app.routes.ts
  shell/
  features/
    dashboard/
    production-orders/
    work-orders/
    karigars/
    gold-inventory/
    catalog/
    wholesale-sales/
  core/
    auth/
    guards/
    navigation/
    organization-context/
```

هر feature با lazy routes، facade/service، page، presentational components و tests تفکیک شود. UI shared فقط از `packages/design-system-angular` استفاده کند؛ هیچ feature module تولیدکننده در بنکدار import نشود.

## 8. Naming و coding standards

- نام فایل kebab-case و مسئولیت‌محور؛ نام کلاس PascalCase؛ متغیر camelCase.
- Domain types و API DTOها جدا باشند.
- `Result`/typed errors یا exception mapping یک‌دست انتخاب شود؛ خطاها را swallow نکن.
- هیچ `catch` خالی، `console.log` production یا `any` بدون justification.
- هر endpoint و use case تست دارد.
- هر route دارای schema validation و authorization policy صریح باشد.
- هر کامپوننت باید loading/error/empty/success state لازم را داشته باشد.
- comment فقط برای چرایی پیچیده، به انگلیسی؛ کد self-explanatory باشد.

## 9. Architecture Decision Records

هر ADR شامل: عنوان، وضعیت، تاریخ، مسئله، context، گزینه‌ها، تصمیم، پیامد مثبت/منفی، migration و لینک مرتبط باشد. حداقل ADRهای اولیه:

- Modular Monolith and Bounded Contexts.
- Separate Persona Applications.
- Multi-Tenant Isolation.
- Money and Weight Precision.
- Double-entry Financial Ledger.
- Gold Quantity Ledger and Fine Gold Equivalent.
- Event Outbox/Inbox.
- Subscription-only Revenue.
- Import Adapter Strategy.
- Persian Localization and Jalali Calendar.
