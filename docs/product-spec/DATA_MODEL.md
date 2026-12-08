# Data Model & Persistence Rules

## 1. اصول مدل داده

- مدل با Bounded Context مالک داده طراحی شود؛ هیچ جدول عمومی مبهمی برای همه داده‌ها نساز.
- هر داده تجاری متعلق به یک `organization_id` است، مگر داده عمومی پلتفرم یا پروفایل مصرف‌کننده.
- شناسه همه Entityها UUIDv7 تولیدشده در برنامه باشد.
- زمان فنی به UTC ذخیره شود؛ Business Date با timezone سازمانی `Asia/Tehran` و نگهداری تاریخ استاندارد backend ثبت شود.
- وزن با `NUMERIC(20,6)` گرم و پول با `BIGINT` ریال ذخیره شود. مقدار محاسباتی هرگز float نباشد.
- عیار با `SMALLINT` fineness بر مبنای 1000؛ مقدار مجاز باید از policy/version rulebook بیاید، نه حد ثابت داخل مدل.
- همه اسناد snapshot از داده‌هایی که روی مبلغ/وزن/توافق اثر دارند نگه دارند.
- داده master قابل ویرایش است؛ داده سند ثبت‌شده immutable و با سند اصلاحی تغییر می‌کند.
- برای جدول‌های پرتغییر index، uniqueness و retention policy تعریف کن.

## 2. Context: Identity

### `identity.users`
- `id`, `phone_e164`, `phone_verified_at`, `email`, `email_verified_at`, `display_name`, `status`, `locale`, `timezone`, `created_at`, `updated_at`.
- unique روی `phone_e164` برای User فعال؛ وضعیت حذف/ادغام با policy مشخص.

### `identity.credentials`
- `id`, `user_id`, `type`, `secret_hash`, `created_at`, `rotated_at`, `revoked_at`.
- OTP خام یا password خام هرگز ذخیره نشود.

### `identity.otp_challenges`
- `id`, `destination`, `purpose`, `code_hash`, `expires_at`, `attempt_count`, `consumed_at`, `created_at`.
- rate limit بر اساس IP، شماره و مقصد؛ OTP یک‌بارمصرف و کوتاه‌عمر.

### `identity.sessions`
- `id`, `user_id`, `refresh_token_hash`, `device_label`, `ip_hash_or_masked`, `user_agent`, `expires_at`, `revoked_at`, `last_seen_at`.
- token rotation و reuse detection.

## 3. Context: Organizations & Authorization

### `organizations.organizations`
- `id`, `legal_name`, `display_name`, `slug`, `primary_business_type`, `status`, `registration_number`, `national_id`, `tax_id`, `contact_phone`, `province_code`, `city_code`, `address`, `postal_code`, `timezone`, `created_at`, `updated_at`.
- اطلاعات حقوقی sensitive رمزگذاری ستونی/فیلدی شوند؛ جمع‌آوری صرفاً در صورت نیاز.

### `organizations.business_capabilities`
- `organization_id`, `capability_code`, `enabled_at`, `disabled_at`.
- چند فعالیت برای یک سازمان مجاز است.

### `organizations.memberships`
- `id`, `organization_id`, `user_id`, `status`, `joined_at`, `ended_at`, `invited_by`.
- unique فعال روی `(organization_id, user_id)`.

### `organizations.membership_roles`
- `membership_id`, `role_code`, `scope_type`, `scope_id`.

### `organizations.locations`
- `id`, `organization_id`, `code`, `name`, `type`, `address`, `is_active`.

### `authorization.role_permissions`
- `role_code`, `permission_code`, `resource_scope`, `effect`.
- permissionها در کد/seed نسخه‌دار تعریف می‌شوند؛ نقش‌ها از پنل به مجموعه permissionهای مجاز نگاشت می‌شوند.

### `organizations.invitations`
- `id`, `organization_id`, `phone_or_email`, `role_template`, `token_hash`, `expires_at`, `accepted_at`, `revoked_at`, `created_by`.

## 4. Context: Subscriptions

### `subscriptions.plans`
- `id`, `code`, `name`, `billing_period`, `price_rial`, `currency_code`, `is_active`, `effective_from`, `effective_to`, `version`.

### `subscriptions.plan_entitlements`
- `plan_id`, `feature_code`, `limit_value`, `limit_unit`, `behavior_on_limit`.

### `subscriptions.subscriptions`
- `id`, `organization_id`, `plan_id`, `status`, `started_at`, `current_period_start`, `current_period_end`, `trial_end`, `cancel_at_period_end`, `ended_at`, `version`.

### `subscriptions.invoices` و `subscription_payments`
- invoice شامل line، تخفیف، tax اگر قانوناً لازم، مبلغ ریالی و وضعیت.
- payment فقط پرداخت اشتراک SaaS؛ `provider`, `provider_reference`, `amount_rial`, `status`, `verified_at`.
- هیچ payment record در این context نباید به تسویه معامله اعضا تعبیر شود.

## 5. Context: Network

### `network.relationships`
- `id`, `requester_org_id`, `target_org_id`, `status`, `requested_at`, `accepted_at`, `ended_at`.
- unique فعال برای زوج سازمان بدون جهت تکراری؛ سیاست canonical ordering برای uniqueness.

### `network.data_shares`
- `relationship_id`, `owner_org_id`, `resource_type`, `permission_code`, `scope_json`, `granted_at`, `revoked_at`.

### `network.trade_references`
- `id`, `seller_org_id`, `buyer_org_id`, `source_document_type`, `source_document_id`, `counter_document_ref`, `status`, `correlation_id`.
- فقط ارجاع و وضعیت تطبیق؛ دفتر مالی مشترک نیست.

## 6. Context: Catalog

### `catalog.product_families`
- گروه/دسته محصول؛ `organization_id`, `name`, `code`, `parent_id`.

### `catalog.designs`
- مدل اصلی، `design_code`, `name`, `description`, `design_version`, `status`, `media_refs`, `cad_document_ref`.

### `catalog.skus`
- `sku`, `design_id`, `organization_id`, `product_family_id`, `metal_type`, `fineness`, `nominal_gross_weight_g`, `nominal_net_metal_weight_g`, `stone_weight_g`, `stone_profile`, `size`, `color`, `barcode`, `status`.
- Variantهای سایز/وزن/عیار SKU مستقل یا variant record با سیاست روشن باشند.

### `catalog.product_compliance_data`
- `sku_id`, `manufacturer_code`, `standard_mark`, `assay_reference`, `certificate_document_id`, `verified_source`, `verified_at`, `status`.
- صرف ثبت داده در این جدول به معنی تأیید رسمی/اصالت نیست.

### `catalog.public_listings`
- `organization_id`, `sku_id`, `visibility`, `published_at`, `public_description`, `display_price_snapshot_id`, `stock_visibility`, `contact_mode`.
- انتشار نیازمند consent مالک داده است.

## 7. Context: Pricing

### `pricing.rate_observations`
- `id`, `organization_id` nullable برای نرخ عمومی یا دستی سازمانی، `metal_code`, `fineness_basis`, `price_per_gram_rial`, `source_code`, `observed_at`, `valid_from`, `valid_until`, `approved_by`, `status`.

### `pricing.rules`
- `id`, `organization_id`, `document_type`, `version`, `effective_from`, `effective_to`, `formula_json`, `rounding_policy`, `status`.

### `pricing.snapshots`
- `id`, `organization_id`, `rule_id`, `rate_observation_id`, `inputs_json`, `components_json`, `total_rial`, `created_at`, `created_by`.

## 8. Context: Manufacturing

### `manufacturing.boms` و `bom_lines`
- BOM versioned، effective dates، SKU/design، component type، quantity/weight، scrap allowance، substitution rules.

### `manufacturing.routings` و `routing_operations`
- routing version، step code، sequence، predecessor، work center, estimated duration, labor pricing basis, required skill.

### `manufacturing.production_orders`
- `organization_id`, `order_number`, `source_sales_order_id`, `customer_org_id`, `due_date`, `priority`, `status`, `bom_version_snapshot`, `routing_version_snapshot`, `pricing_snapshot_id`.

### `manufacturing.work_orders`
- `production_order_id`, `operation_id`, `assigned_member_id`, `assigned_contractor_id`, `planned_quantity`, `actual_quantity`, `started_at`, `completed_at`, `status`.

### `manufacturing.job_tickets`
- تحویل کار به شخص/استادکار، موعد، اجرت snapshot و شرط تحویل.

### `manufacturing.material_consumptions`, `outputs`, `scrap_records`, `quality_checks`
- مصرف، خروجی، ضایعات و QC با ارجاع به work order و movement ledger.

## 9. Context: Inventory

### `inventory.warehouses` و `locations`
- سازمان، شعبه، نوع، کد، وضعیت و hierarchy محل.

### `inventory.stock_items`
- کالا یا lot، SKU، location، owner/consignment owner، quantity، status.

### `inventory.reservations`
- order ref، SKU/lot، quantity، expires_at، status.

### `inventory.stock_movements`
- از/به، نوع حرکت، quantity، source document ref، posted status؛ movement journal immutable.

## 10. Context: Gold Ledger

مدل دقیق در `GOLD_AND_ACCOUNTING.md` تعریف شده است. موجودیت‌های اصلی:
- `gold_ledger.metal_accounts`
- `gold_ledger.metal_movements`
- `gold_ledger.metal_movement_lines`
- `gold_ledger.purity_conversions`
- `gold_ledger.assays`
- `gold_ledger.reconciliations`

هر movement باید physical weight، fineness، fine-gold-equivalent و نوع علت را جدا نگه دارد.

## 11. Context: Financial Accounting

- `financial_accounting.fiscal_years`
- `financial_accounting.chart_accounts`
- `financial_accounting.journals`
- `financial_accounting.journal_lines`
- `financial_accounting.parties`
- `financial_accounting.receipts`
- `financial_accounting.payments`
- `financial_accounting.bank_accounts`
- `financial_accounting.cheques`
- `financial_accounting.reconciliations`

هر journal posted باید جمع بدهکار و بستانکار برابر داشته باشد. سند source reference و reversal chain دارد.

## 12. Context: Sales & Procurement

- `sales.quotations`, `sales.orders`, `sales.order_lines`, `sales.invoices`, `sales.deliveries`, `sales.returns`.
- `procurement.purchase_requests`, `procurement.purchase_orders`, `procurement.receipts`, `procurement.vendor_returns`.
- قیمت، وزن، عیار، مالیات، اجرت و طرف حساب در line/snapshot مستقل هستند.
- اسناد دارای status، version، source reference، approval و audit هستند.

## 13. Context: Documents, Imports, Notifications

- Documents: file metadata، hash، owner، visibility، scan status، object key، retention.
- Imports: source system، batch، adapter، file hash، mapping version، preview، row results، duplicate candidates، commit status.
- Notifications: event ref، user/org، channel، template version، payload safe، status، attempts، delivered_at.

## 14. قیدهای دیتابیس ضروری

- `NOT NULL` برای organization_id در همه داده‌های tenant.
- `CHECK` برای مقدارهای غیرمنفی وزن/مبلغ در جاهایی که ماهیتاً منفی نیستند.
- negative stock فقط با policy سازمان و audit؛ پیش‌فرض ممنوع.
- unique document number در scope `(organization_id, fiscal_year_id, document_type, number)`.
- idempotency key unique در scope principal/endpoint.
- unique outbox event ID و inbox `(consumer_name, event_id)`.
- indexed fields: `organization_id`, `status`, `created_at`, `document_date`, `party_id`, `sku_id`, `due_date`, و کلیدهای جست‌وجوی مجاز.
- FK داخلی Context اجباری؛ cross-context references با opaque ID/Port و در صورت نیاز integrity check غیرمالکانه؛ Repository Context دیگر را از جدول مستقیم query نکن.

## 15. داده حساس و چرخه عمر

- شماره ملی، شناسه مالیاتی، نشانی دقیق، مدارک هویتی و اطلاعات بانکی sensitive هستند.
- field encryption با کلید مدیریت‌شده از env/secret manager؛ کلید در DB یا repo ذخیره نشود.
- log، analytics و error payload نباید داده حساس یا OTP داشته باشند.
- Data export برای مالک سازمان و با permission/audit.
- retention و حذف/ناشناس‌سازی بر اساس قانون قابل پیکربندی؛ اسناد مالی/وزنی تا پایان دوره قانونی حذف نشوند.
- دسترسی Support به داده سازمان فقط با تیکت، مجوز محدود، زمان انقضا، audit و ترجیحاً تأیید سازمان باشد.
