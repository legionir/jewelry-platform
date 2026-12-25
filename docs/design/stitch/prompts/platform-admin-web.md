# پرامپت‌های صفحه‌به‌صفحه — `platform-admin-web` (ادمین پلتفرم)

> قبل از هر پرامپت، متن `00-master-style.md` را بفرستید و تصویر قالب تأییدشدهٔ صفحهٔ اول را پیوست کنید.
> تصویر پیوست هر صفحه: `docs/audit/ui-screenshots/platform-admin-web/desktop/<page>.png` (فقط برای محتوا و ساختار، نه استایل).

---

## 1. login — ورود (`/login`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/login.png`
- **پرامپت:**
```text
Design the "ورود" screen for the platform admin panel, identical in style to the master template.
Shared login pattern: centered card max-width 420px on page background, brand mark
"جواهریار | مدیریت پلتفرم" above, no sidebar. Content: H1 "ورود | ثبت‌نام", subtitle "شماره موبایل
خود را وارد کنید تا کد تأیید برایتان ارسال شود.", field "شماره موبایل" (tel), primary full-width
"دریافت کد تأیید"; hidden step 2 field "کد تأیید" + primary "تأیید و ورود" + ghost "ویرایش شماره";
error alert (soft danger); loading state on button. Dynamic hooks: data-field="phone", "code",
"errorMessage".
```

## 2. dashboard — داشبورد (`/dashboard`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/dashboard.png`
- **پرامپت:**
```text
Design the platform-admin "داشبورد" screen matching the master template.
Content inside main:
- Page header H1 "داشبورد" + subtitle "خلاصهٔ سازمان‌ها، اشتراک‌ها، فاکتورها و تیکت‌های پشتیبانی" +
  header primary "پلن جدید".
- KPI grid: 4 stat cards: "سازمان‌های فعال" (۵), "اشتراک‌های فعال" (۴), "فاکتورهای پرداخت‌نشده" (۲),
  "تیکت‌های باز" (۳).
- Two-column section: Card "آخرین فاکتورها" compact table (شماره / سازمان / مبلغ / وضعیت badge) 3 rows
  + link "همهٔ فاکتورها"; Card "اقدام‌های سریع" 2×2 tiles: "پلن‌ها", "اشتراک‌ها", "فاکتورها",
  "گزارش درآمد".
Dynamic hooks: data-repeat="kpis", data-repeat="invoices", data-repeat="quickActions". States:
loading skeleton; error alert.
```

## 3. plans — پلن‌ها (`/plans`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/plans.png`
- **پرامپت:**
```text
Design the "پلن‌ها" list screen matching the master template.
Content inside main:
- Page header H1 "پلن‌ها" + header primary link "پلن جدید" (or button) + secondary "به‌روزرسانی".
- Card: table columns کد (mono) / نام / قیمت (ریال) / دوره (ماهانه/سالانه) / وضعیت badge (فعال
  success / غیرفعال muted) / عملیات (small secondary button "مشاهده"). 4 rows.
- Empty state "پلنی ثبت نشده است."; loading skeleton; error alert.
Dynamic hooks: data-repeat="plans"; fields code, name, priceLabel, cycleLabel, activeLabel. Keep
the action button styling exactly like the master template's small secondary button.
```

## 4. plan-new — پلن جدید (`/plans/new`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/plan-new.png`
- **پرامپت:**
```text
Design the "ایجاد پلن جدید" form screen matching the master template.
Content inside main:
- Page header H1 "ایجاد پلن جدید" + header link "بازگشت به لیست".
- Card "مشخصات پلن": flat form-row fields "کد پلن" (placeholder plan-gold), "نام", "قیمت (ریال)"
  (inputmode decimal), "دوره" select (ماهانه / سالانه), checkbox "فعال", primary "ایجاد پلن".
- Error alert above form; loading state on primary button.
Dynamic hooks: form fields code, name, price, billingCycle, isActive.
```

## 5. plan-edit — ویرایش پلن (`/plans/:id/edit`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/plan-edit.png`
- **پرامپت:**
```text
Design the "ویرایش پلن" form screen matching the master template.
Content inside main:
- Page header H1 "ویرایش پلن" + subtitle plan code (mono muted) + header link "بازگشت به لیست".
- Card "مشخصات پلن": flat form-row fields "کد پلن", "نام", "قیمت (ریال)" (inputmode decimal),
  "دوره" select (ماهانه / سالانه), checkbox "فعال", secondary "انصراف", primary "ذخیره تغییرات".
- Error alert above form; loading state on primary button; also a compact "جزئیات" label/value block
  (شناسه پلن، تعداد اشتراک‌های فعال) at the top of the card.
Dynamic hooks: form fields code, name, price, billingCycle, isActive.
```

## 6. subscriptions — اشتراک‌ها (`/subscriptions`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/subscriptions.png`
- **پرامپت:**
```text
Design the "اشتراک‌ها" screen matching the master template.
Content inside main:
- Page header H1 "اشتراک‌ها".
- Card "یافتن اشتراک سازمان": flat form-row field "شناسه سازمان" (placeholder org-...), secondary
  "یافتن"; below it a result row "وضعیت: فعال (badge) —" + small secondary button "جزئیات"; or muted
  hint "اشتراکی برای این سازمان یافت نشد."
- Card "ساخت اشتراک": flat form-row fields "شناسه سازمان", "شناسه پلن" (placeholder uuid پلن),
  checkbox "شروع آزمایشی", primary "ساخت".
- Error alert above cards.
Dynamic hooks: form fields orgId, newOrg, newPlan, trial; result field statusLabel. States: loading
state on find/create buttons; inline error.
```

## 7. subscription-detail — جزئیات اشتراک (`/subscriptions/:orgId`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/subscription-detail.png`
- **پرامپت:**
```text
Design the "جزئیات اشتراک" screen matching the master template.
Content inside main:
- Page header H1 "جزئیات اشتراک" + subtitle org id (mono muted) + badge of current status + header
  link "بازگشت به لیست".
- Card "مشخصات اشتراک": label/value rows (سازمان، پلن، وضعیت، تاریخ شروع، پایان دوره، آزمایشی؟).
- Card "تایم‌لاین وضعیت": vertical timeline (3 items, each: date muted, event title semibold, note
  muted, colored dot matching event type success/warning/danger) + empty hint.
- Card "اعمال رویداد": flat form-row fields "رویداد" select (تمدید / ارتقا / لغو / فعال‌سازی مجدد),
  "توضیحات" input, primary "اعمال رویداد".
Dynamic hooks: data-repeat="timeline"; fields eventLabel, dateLabel, noteLabel, variant; form fields
event, note. States: loading skeleton; error alert.
```

## 8. invoices — فاکتورها (`/invoices`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/invoices.png`
- **پرامپت:**
```text
Design the "فاکتورها" screen matching the master template.
Content inside main:
- Page header H1 "فاکتورها".
- Card "یافتن فاکتورها": flat form-row field "شناسه سازمان" (placeholder org-...), secondary "نمایش".
- Card "صدور فاکتور": flat form-row fields "شناسه اشتراک", "مبلغ (ریال)" (inputmode decimal), primary
  "صدور".
- Card "فهرست فاکتورها": table columns شماره (mono) / مبلغ / وضعیت badge (صادرشده warning، پرداخت‌شده
  success، لغوشده danger) / عملیات (small secondary "پرداخت" + ghost "ابطال"). 4 rows; empty state
  "فاکتوری یافت نشد."; loading skeleton; error alert.
Dynamic hooks: data-repeat="invoices"; fields number, amountLabel, statusLabel, statusVariant.
```

## 9. billing-reports — گزارش درآمد (`/billing-reports`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/billing-reports.png`
- **پرامپت:**
```text
Design the "گزارش درآمد" screen matching the master template.
Content inside main:
- Page header H1 "گزارش درآمد" + subtitle "MRR، ARR، دریافتی، طلب باز و تفکیک وضعیت اشتراک‌ها" +
  header secondary "به‌روزرسانی".
- KPI grid: 4 stat cards: "MRR" (۱۲۰٬۰۰۰٬۰۰۰ ریال), "ARR" (۱٬۴۴۰٬۰۰۰٬۰۰۰ ریال), "دریافتی" (۸۵۰٬۰۰۰٬۰۰۰
  ریال), "طلب باز" (۳۵۰٬۰۰۰٬۰۰۰ ریال).
- Card "تفکیک وضعیت اشتراک‌ها": table columns وضعیت (badge) / تعداد / سهم (percentage + thin progress
  bar with primary fill on surface-sunken track) — 4 rows. Below: muted note of report time.
- Optionally a second card "روند ماهانه" as a simple table (ماه / MRR / دریافتی) 4 rows (no chart
  library, CSS bars allowed only as thin primary bars on sunken track).
Dynamic hooks: data-repeat="kpis", data-repeat="statusBreakdown", data-repeat="monthly". States:
loading skeleton; error alert.
```

## 10. tenants — مستاجران (`/tenants`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/tenants.png`
- **پرامپت:**
```text
Design the "مستاجران" screen matching the master template.
Content inside main:
- Page header H1 "مستاجران" + subtitle "کلید پلتفرم و سازمان" + header primary/ secondary actions.
- Card "ثبت/همگام‌سازی مستاجر": flat form-row fields "کلید پلتفرم" (mono input), "سازمان" select,
  primary "ثبت/همگام‌سازی".
- Card: result count line "فهرست (۴)" + table columns نام سازمان / کلید پلتفرم (mono) / وضعیت badge /
  تاریخ ایجاد / عملیات (text link "مشاهده"). 4 rows.
- Empty state "مستاجری ثبت نشده است."; loading skeleton; error alert.
Dynamic hooks: data-repeat="tenants"; fields name, platformKey, statusLabel, statusVariant,
createdAtLabel. Form fields platformKey, organization.
```

## 11. support — پشتیبانی (`/support`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/support.png`
- **پرامپت:**
```text
Design the "پشتیبانی" screen matching the master template.
Content inside main:
- Page header H1 "پشتیبانی" + subtitle "تیکت‌های سازمان جاری" + header secondary "به‌روزرسانی".
- Card "تیکت‌های سازمان جاری": table columns شماره (mono) / موضوع / اولویت badge (عادی، بالا، فوری) /
  وضعیت badge (باز، در بررسی، بسته) / تاریخ / عملیات (text link "مشاهده" + small secondary
  "پاسخ"). 3 rows.
- Detail card below (when a ticket is selected): subject header, message thread (2 message bubbles:
  author + time muted, body text; staff message with primary-soft background) + reply form-row
  ("پاسخ" input/textarea-like field + primary "ارسال پاسخ") + secondary "بستن تیکت".
Dynamic hooks: data-repeat="tickets", data-repeat="messages"; fields number, subject, priorityLabel,
priorityVariant, statusLabel, statusVariant, dateLabel. States: loading skeleton; empty "تیکتی ثبت
نشده است."; error alert.
```

## 12. providers — ارائه‌دهندگان (`/providers`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/providers.png`
- **پرامپت:**
```text
Design the "ارائه‌دهندگان" screen matching the master template.
Content inside main:
- Page header H1 "ارائه‌دهندگان" + subtitle "سرویس‌های بیرونی پلتفرم و وضعیت اتصال" + header
  secondary "به‌روزرسانی".
- Card "فهرست ارائه‌دهندگان": table columns نام / نوع سرویس / وضعیت badge (فعال success، غیرفعال
  muted، خطا danger) / آخرین بررسی (Jalali time) / عملیات (small secondary "فعال‌سازی"/"غیرفعال‌سازی"
  + ghost "آزمایش اتصال"). 4 rows.
- Empty state "ارائه‌دهنده‌ای ثبت نشده است."; loading skeleton; error alert.
Dynamic hooks: data-repeat="providers"; fields name, serviceType, statusLabel, statusVariant,
lastCheckedLabel.
```

## 13. audit — حسابرسی مدیریتی (`/audit`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/platform-admin-web/desktop/audit.png`
- **پرامپت:**
```text
Design the "حسابرسی مدیریتی" screen matching the master template.
Content inside main:
- Page header H1 "حسابرسی مدیریتی" + subtitle "گزارش اقدامات مدیریتی و رویدادهای پلتفرم" + header
  secondary "به‌روزرسانی".
- Card: filter flat form-row fields "نوع رویداد" select, "از تاریخ" input, "تا تاریخ" input, secondary
  "اعمال فیلتر"; then table columns زمان (Jalali) / کاربر / اقدام / موجودیت (mono) / نتیجه badge
  (موفق success، ناموفق danger) / جزئیات (text link "مشاهده"). 5 rows.
- Empty state "رویدادی ثبت نشده است."; loading skeleton; error alert.
Dynamic hooks: data-repeat="events"; fields timeLabel, actor, actionLabel, entity, resultLabel,
resultVariant.
```
