# Permission Matrix & Governance

## 1. اصول

- permissionها action-based هستند؛ نام نقش به‌تنهایی مجوز نیست.
- default deny.
- scope پیش‌فرض Organization است؛ branch/warehouse/document scope محدودتر قابل تعریف است.
- Separation of Duties برای عملیات حساس فعال باشد.
- creator نباید در صورت نیاز approval مستقل، خودش سند حساس را تأیید کند.
- permission در API و Application layer enforce شود؛ UI فقط نمایش را کنترل کند.
- هر role می‌تواند custom permission set محدودشده داشته باشد؛ tenant نمی‌تواند permission سیستمی خطرناک را به خود اعطا کند.

## 2. کد Permission

قالب: `<context>.<resource>.<action>`.

نمونه:
- `organization.members.read`
- `organization.members.invite`
- `organization.settings.update`
- `production.orders.create`
- `production.orders.approve`
- `gold_ledger.movements.post`
- `gold_ledger.adjustments.approve`
- `accounting.journals.post`
- `accounting.periods.close`
- `sales.orders.accept`
- `sales.invoices.issue`
- `inventory.stock.adjust`
- `imports.batch.commit`
- `reports.financial.export`
- `network.relationship.manage`
- `catalog.listing.publish`
- `subscription.manage`

هر permission دارای description، context، resource، action، dangerous flag و scope rules باشد.

## 3. Default Roles per Organization

### Organization Owner

- دسترسی مدیریتی کامل به تنظیمات سازمان، اعضا، نقش‌ها، شعبه، اشتراک و data export.
- دسترسی به اسناد مالی/وزنی فقط طبق business capability و policy؛ owner نقش admin است ولی تمام approvalها را نباید خودکار bypass کند.
- امکان افزودن/حذف عضو و اعطای فقط roleهای پایین‌تر از platform role.
- هیچ دسترسی به سازمان دیگر ندارد.

### Organization Admin

- تنظیمات عملیاتی، کاربران و گزارش‌ها.
- دسترسی مالی/وزنی طبق permissionهای صریح.
- مدیریت role فقط در محدوده مجاز.
- امکان مشاهده همه داده‌های سازمان در صورت permission.

### Accountant

- مشاهده/ایجاد سند مالی، دریافت/پرداخت، طرف حساب و گزارش مالی.
- ثبت journal؛ posting اسناد حساس می‌تواند نیازمند approval باشد.
- دسترسی به دفتر وزنی فقط read یا سطح مشخص؛ مجوز تغییر موجودی طلا به‌صورت پیش‌فرض ندارد.
- export مالی auditشده.

### Treasury / Gold Custodian

- مدیریت receipt/issue/transfer و شمارش موجودی.
- مشاهده مانده حساب‌های مجاز فلزی.
- adjustment و assay approval فقط با دو مرحله approval.
- دسترسی به اطلاعات مالی/مشتری فقط در حد عملیات لازم.

### Production Manager

- برنامه تولید، BOM/routing، سفارش تولید، assignment و QC.
- مشاهده مقدار/وضعیت مواد لازم.
- issue/return فلز با تأیید مجاز؛ approval adjustment ندارد مگر نقش ثانویه.
- مشاهده بهای تمام‌شده فقط در صورت permission.

### Workshop Operator / Karigar

- مشاهده taskهای تخصیص‌یافته.
- ثبت پیشرفت، مقدار خروجی، نیاز به اصلاح و درخواست تحویل.
- مشاهده اطلاعات مشتری/مبلغ معامله خارج از scope کار ممنوع.
- تأیید دریافت مواد خود و ثبت برگشت؛ امکان تغییر مستقیم ledger ندارد.

### Sales Manager

- مشتریان، catalog، quotation، سفارش فروش، رزرو و پیگیری ارسال.
- مشاهده لیست قیمت‌های مجاز و مانده اعتباری محدود.
- دسترسی به هزینه تولید/دفتر کل فقط با permission جدا.

### Warehouse Operator

- دریافت/صدور/انتقال موجودی در انبار تخصیص‌یافته.
- شمارش و اعلام اختلاف؛ adjustment نهایی نیازمند approver.
- فقط branch/warehouseهای scope شده.

### Read-only / Auditor

- مشاهده گزارش/اسناد در scope مجاز.
- بدون mutation، export فقط با permission.
- audit log read در scope سازمان.

### Customer / External Partner

- این نقش داخلی سازمان نیست؛ صرفاً external relationship permission.
- دسترسی فقط به سفارش/کاتالوگ/سند shareشده‌ای که به همان سازمان مربوط است.
- هیچ دسترسی عمومی به جداول/لیست داخلی سازمان طرف مقابل ندارد.

## 4. Platform Roles

- `platform_support`: تیکت، وضعیت سرویس و metadata؛ بدون دسترسی عادی به محتوای خصوصی.
- `platform_compliance_reviewer`: مشاهده مدارک/رکوردهای قانونی موردنیاز، با purpose و audit.
- `platform_billing_admin`: پلن، اشتراک و پرداخت SaaS؛ بدون دسترسی به دفتر مالی کاربران.
- `platform_security_admin`: مدیریت policy/session/incident؛ دسترسی داده محدود.
- `platform_super_admin`: emergency access فقط با MFA/re-auth، reason، expiry، notification و audit immutable.

Platform role هرگز از UI role سازمان مشتق نشود.

## 5. ماتریس پیش‌فرض سطح بالا

`C=Create`, `R=Read`, `U=Update Draft`, `P=Post/Approve`, `E=Export`, `A=Admin`.

| Resource | Owner | Admin | Accountant | Production Mgr | Operator | Sales Mgr | Warehouse | Auditor |
|---|---|---|---|---|---|---|---|---|
| Organization settings | A | A* | R | R | - | R | R | R |
| Members/roles | A | A* | - | - | - | - | - | R* |
| Product catalog | A | A | R | C/R/U | R* | C/R/U | R | R |
| Production orders | A | A | R | C/R/U/P* | R* | R/C* | R | R |
| Job tickets | A | A | R | C/R/U/P* | R/U* | - | R* | R |
| Gold ledger | A* | A* | R* | R* | R* | R* | R/U* | R |
| Gold movement post | A* | A* | - | C* | C* | - | C* | - |
| Gold adjustment approve | A** | A** | - | - | - | - | - | R |
| Financial journals | A* | A* | C/R/U | R* | - | R* | - | R |
| Financial posting | A** | A** | P* | - | - | - | - | - |
| Sales orders | A | A | R | R | - | C/R/U/P* | R* | R |
| Stock transfer | A | A | R | R | - | R* | C/R/U* | R |
| Reports export | A | A* | E* | E* | - | E* | E* | E* |
| Import commit | A** | A** | C* | C* | - | C* | C* | - |

علامت‌ها:
- `*`: فقط با permission جزئی/محدوده شعبه/سازمان.
- `**`: نیازمند approval مستقل یا re-authentication؛ برای adjustment یا import مالی/وزنی، creator/approver باید جدا باشد.
- `-`: دسترسی پیش‌فرض ندارد.

این جدول template اولیه است. پیاده‌سازی باید permissionهای granular و configurable ایجاد کند؛ جدول جایگزین policy engine نیست.

## 6. Approval Policies

موارد پیش‌فرض نیازمند approval:
- ثبت/تغییر opening balance.
- Gold ledger adjustment.
- Assay adjustment و purity conversion با variance.
- بستن/بازکردن دوره مالی.
- journal manual بالاتر از threshold سازمان.
- تغییر price rule فعال.
- import committed شامل دفتر مالی/وزنی.
- حذف/غیرفعال‌سازی user دارای اسناد.
- export حساس حجیم.
- دسترسی پشتیبانی به داده private.

Thresholdها قابل تنظیم، تاریخ‌دار و auditشده باشند. approval workflow از یک Approver یا چند سطح قابل تعریف باشد.

## 7. Permission Evaluation Sequence

برای هر mutation:
1. session معتبر است؟
2. user active است؟
3. active organization membership معتبر است؟
4. organization فعال است؟
5. subscription entitlement لازم فعال است؟
6. permission action وجود دارد؟
7. scope (branch/warehouse/resource) معتبر است؟
8. resource متعلق به همان tenant است؟
9. relationship/data-share/consent لازم وجود دارد؟
10. وضعیت resource اجازه transition می‌دهد؟
11. approval یا re-auth لازم است؟

هر شکست به deny، audit مناسب و error code استاندارد ختم شود.

## 8. Acceptance

- role معمولی نمی‌تواند به خودش permission حساس اعطا کند.
- Warehouse Operator فقط انبارهای مجاز را می‌بیند.
- Karigar فقط jobهای تخصیص‌یافته را می‌بیند.
- Accountant نمی‌تواند بدون permission دفتر وزنی را adjustment کند.
- creator و approver برای adjustment حساس یک شخص نباشند.
- external partner فقط اسناد share شده را ببیند.
- Platform Support بدون elevated access به محتوای private دسترسی نداشته باشد.
- تمام grant/revoke/approval/access events در audit ثبت شوند.

## 9. نقشه به پیاده‌سازی (بخش × نقش × پلن)

ماتریس عملیاتی هفت بخش (API، تولیدکننده، طلافروش، عمده‌فروش، کیفی، مصرف‌کننده، ادمین پلتفرم)
به‌همراه مدل احراز، مجوزهای خواندن/نوشتن و `features` پلن در
`docs/security/auth-rbac.md` §۶ مستند است. مرجع کد آن
`apps/api/src/contexts/authorization/domain/section-roles.ts` و تست نگهبان آن
`apps/api/src/contexts/authorization/section-roles.test.ts` است؛ این جدول‌های template
جایگزین `PERMISSIONS_MATRIX` در `permissions.ts` نیستند.
