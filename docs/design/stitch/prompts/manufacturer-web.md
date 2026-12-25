# پرامپت‌های صفحه‌به‌صفحه — `manufacturer-web` (تولیدکننده)

> قبل از هر پرامپت، متن `00-master-style.md` را بفرستید و تصویر قالب تأییدشدهٔ صفحهٔ اول را پیوست کنید.
> تصویر پیوست هر صفحه: `docs/audit/ui-screenshots/manufacturer-web/desktop/<page>.png` (فقط برای محتوا و ساختار، نه استایل).

---

## 1. login — ورود (`/login`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/login.png`
- **پرامپت:**
```text
Design the "ورود" screen for the manufacturer panel, identical in style to the master template.
Shared login pattern: centered card max-width 420px on page background, brand mark
"جواهریار | تولیدکننده" above, no sidebar. Content: H1 "ورود | ثبت‌نام", subtitle "شماره موبایل خود
را وارد کنید تا کد تأیید برایتان ارسال شود.", field "شماره موبایل" (tel), primary full-width
"دریافت کد تأیید"; hidden step 2 field "کد تأیید" + primary "تأیید و ورود" + ghost "ویرایش شماره";
error alert (soft danger); loading state on button. Dynamic hooks: data-field="phone", "code",
"errorMessage".
```

## 2. dashboard — داشبورد (`/dashboard`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/dashboard.png`
- **پرامپت:**
```text
Design the manufacturer "داشبورد" screen matching the master template.
Content inside main:
- Page header H1 "داشبورد" + subtitle "خلاصهٔ دستورهای تولید، دستورهای کار و تیکت‌ها" + header
  primary "دستور تولید جدید".
- KPI grid: 4 stat cards: "دستورهای تولید باز" (۳), "دستورهای کار فعال" (۲), "Job Ticket باز" (۲),
  "استادکاران فعال" (۴).
- Two-column section: Card "آخرین دستورهای کار" compact table (کد / دستور تولید / پیشرفت / وضعیت
  badge) 3 rows + link "همهٔ دستورهای کار"; Card "اقدام‌های سریع" 2×2 tiles: "دستور تولید جدید",
  "دستور کار", "تیکت‌ها", "استادکار جدید".
Dynamic hooks: data-repeat="kpis", data-repeat="workOrders", data-repeat="quickActions". States:
loading skeleton; error alert.
```

## 3. production-orders — دستورهای تولید (`/production-orders`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/production-orders.png`
- **پرامپت:**
```text
Design the "دستورهای تولید" list screen matching the master template.
Content inside main:
- Page header H1 "دستورهای تولید" + header text link "دستور تولید جدید" (link style, shown when
  user has permission).
- Card: title "فیلتر و فهرست"; flat form-row with field "وضعیت" select (همه / پیش‌نویس / منتشرشده /
  در جریان / تکمیل‌شده / لغوشده); table columns کد (mono) / شناسه محصول / تعداد / وضعیت badge /
  اولویت badge (عادی، بالا، فوری) / تاریخ درخواست (Jalali) / جزئیات (text link "مشاهده"). 4 rows.
  Loading state = skeleton rows inside the card; empty "دستور تولیدی یافت نشد"; error alert above card.
Dynamic hooks: data-repeat="orders"; fields id, code, productId, quantity, statusLabel,
statusVariant, priorityLabel, priorityVariant, requestedDateLabel.
```

## 4. production-order-new — دستور تولید جدید (`/production-orders/new`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/production-order-new.png`
- **پرامپت:**
```text
Design the "ایجاد دستور تولید" form screen matching the master template.
Content inside main:
- Page header H1 "ایجاد دستور تولید" + header link "بازگشت به لیست" (btn-link/link style).
- Card "مشخصات دستور تولید": flat form-row fields "شناسه محصول" input, "تعداد" input
  inputmode numeric, "اولویت" select (عادی / بالا / فوری), "تاریخ درخواست" input (placeholder
  ۱۴۰۵/۰۹/۱۰), primary button "ایجاد دستور تولید".
- Error alert (soft danger) above the form when invalid.
Dynamic hooks: form fields productId, quantity, priority, requestedDate; loading state on primary
button (disabled + "در حال ثبت…").
```

## 5. production-order-detail — جزئیات دستور تولید (`/production-orders/:id`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/production-order-detail.png`
- **پرامپت:**
```text
Design the "جزئیات دستور تولید" screen matching the master template.
Content inside main:
- Page header H1 order code + status badge (soft) + header link "بازگشت" (link/back style).
- Card "مشخصات": label/value rows (شناسه محصول، تعداد، اولویت، تاریخ درخواست، وضعیت).
- Card "پیوست طرح": file input/upload area (dashed border, surface-sunken, icon, text "فایل طرح را
  انتخاب کنید") + list of uploaded file rows (filename mono, size, text link "دانلود") ×2 +
  secondary button "بارگذاری طرح".
- Card "دستورهای کار": compact table (کد / وضعیت badge / پیشرفت / عملیات link "مشاهده") ×2.
- Action bar inside card: secondary "انصراف", primary "انتشار دستور تولید" (only for draft; other
  statuses show muted note).
Dynamic hooks: fields code, statusLabel, statusVariant, productId, quantity, priorityLabel,
requestedDateLabel; data-repeat="attachments", data-repeat="workOrders".
States: loading skeleton; error alert.
```

## 6. work-orders — دستورهای کار (`/work-orders`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/work-orders.png`
- **پرامپت:**
```text
Design the "دستورهای کار" list screen matching the master template.
Content inside main:
- Page header H1 "دستورهای کار".
- Card: title "فیلتر و فهرست"; flat form-row field "وضعیت" select (همه / پیش‌نویس / منتشرشده /
  در جریان / تکمیل‌شده / لغوشده); table columns کد (mono) / دستور تولید / وضعیت badge / پیشرفت
  (e.g. "۲ از ۳") / تاریخ ایجاد (Jalali) / جزئیات (text link "مشاهده"). 4 rows.
Dynamic hooks: data-repeat="orders"; fields id, code, productionOrderId, statusLabel, statusVariant,
progressLabel, createdAtLabel. States: loading skeleton; empty "دستور کاری یافت نشد"; error alert.
```

## 7. work-order-detail — جزئیات دستور کار (`/work-orders/:id`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/work-order-detail.png`
- **پرامپت:**
```text
Design the "جزئیات دستور کار" screen matching the master template.
Content inside main:
- Page header H1 work order code + status badge + header link "بازگشت" + primary button "انتشار
  دستور کار" (when draft).
- Card "مشخصات": label/value rows (دستور تولید، تاریخ ایجاد).
- Card "عملیات‌ها": table columns عملیات / زمان (استاندارد / آماده‌سازی دقیقه) / وضعیت badge /
  استادکار (a select "انتخاب استادکار..." for pending rows, plain name for others) / عملیات
  (small buttons: "تخصیص" secondary, "شروع" ghost for pending; "تکمیل" primary for in_progress).
  3 rows with different statuses.
- Card "ایجاد Job Ticket" (only when released/in progress): flat form-row field "کد Job Ticket"
  placeholder JT-1001 + primary "ایجاد".
Dynamic hooks: data-repeat="operations"; fields sequence, operationLabel, timeLabel, statusLabel,
statusVariant, assignedKarigarId, ticketCode. States: loading skeleton; error alert.
```

## 8. job-tickets — Job Ticketها (`/job-tickets`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/job-tickets.png`
- **پرامپت:**
```text
Design the "Job Ticketها" list screen matching the master template.
Content inside main:
- Page header H1 "Job Ticketها".
- Card: title "فیلتر و فهرست"; flat form-row field "وضعیت" select (همه / باز / بسته); table columns
  کد (mono) / دستور کار / استادکار / وضعیت badge / تاریخ ایجاد (Jalali) / جزئیات (text link
  "مشاهده"). 4 rows.
Dynamic hooks: data-repeat="tickets"; fields id, code, workOrderId, karigarId, statusLabel,
statusVariant, createdAtLabel. States: loading skeleton; empty "Job Ticketی یافت نشد"; error alert.
```

## 9. job-ticket-detail — جزئیات Job Ticket (`/job-tickets/:id`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/job-ticket-detail.png`
- **پرامپت:**
```text
Design the "جزئیات Job Ticket" screen matching the master template.
Content inside main:
- Page header H1 ticket code + status badge (باز/بسته) + header link "بازگشت".
- Card "مشخصات": label/value rows (دستور کار، دستور تولید، استادکار، تاریخ ایجاد، تاریخ بستن، دلیل
  بستن).
- Card "خطوط مواد": table columns شرح / تحویل‌شده / برگشتی / باقی‌مانده / برگشت — in the last column
  for open tickets show an inline input "مقدار برگشت" + small secondary button "ثبت برگشت"; for
  closed tickets a muted dash. 3 rows.
- Card "تحویل ماده" (open only): flat form-row fields "شناسه ماده", "مقدار", primary "ثبت تحویل".
- Card "بستن Job Ticket" (open only): flat form-row field "دلیل بستن (اختیاری)", danger button
  "بستن".
Dynamic hooks: data-repeat="lines"; fields lineId, description, issuedLabel, returnedLabel,
outstandingLabel; form fields materialId, issueQuantity, closeReason. States: loading skeleton;
error alert.
```

## 10. karigars — استادکاران (`/karigars`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/karigars.png`
- **پرامپت:**
```text
Design the "استادکاران و پیمانکاران" list screen matching the master template.
Content inside main:
- Page header H1 "استادکاران و پیمانکاران" + header text link "استادکار جدید" (permission-gated).
- Card: title "فهرست استادکاران"; table columns کد (mono) / نام / نوع (استادکار / پیمانکار) /
  مهارت‌ها / تلفن / وضعیت badge (فعال success / غیرفعال danger) / جزئیات (text link "مشاهده").
  4 rows.
Dynamic hooks: data-repeat="karigars"; fields id, code, name, typeLabel, skills, phone, active,
statusLabel. States: loading skeleton; empty "استادکاری یافت نشد"; error alert.
```

## 11. karigar-new — استادکار جدید (`/karigars/new`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/karigar-new.png`
- **پرامپت:**
```text
Design the "ایجاد پروفایل استادکار" form screen matching the master template.
Content inside main:
- Page header H1 "ایجاد پروفایل استادکار" + header link "بازگشت".
- Card "مشخصات استادکار": flat form-row fields "کد", "نام", "نوع" select (استادکار / پیمانکار),
  "تلفن" (inputmode tel), "مهارت‌ها" (placeholder با کاما جدا کنید), checkbox "فعال", primary
  button "ثبت".
- Error alert above form. Dynamic hooks: form fields code, name, type, phone, skills, active;
  loading state on primary button.
```

## 12. karigar-detail — جزئیات استادکار (`/karigars/:id`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/manufacturer-web/desktop/karigar-detail.png`
- **پرامپت:**
```text
Design the "جزئیات استادکار" screen matching the master template.
Content inside main:
- Page header H1 karigar name + subtitle "code — type" + status badge "غیرفعال" (when inactive) +
  header link "بازگشت".
- Card "مشخصات": label/value rows (تلفن، مهارت‌ها).
- Card "نرخ اجرت": table columns عملیات / مبلغ / واحد / از تاریخ (Jalali) — 3 rows; empty message
  "نرخی ثبت نشده است".
- Card "ثبت نرخ جدید": flat form-row fields "عملیات" select, "مبلغ", "واحد" select (گرم / عدد /
  قطعه), "از تاریخ" (placeholder ۱۴۰۵/۰۹/۰۴), primary "ثبت".
Dynamic hooks: data-repeat="rates"; fields operationLabel, amountLabel, unitLabel, effectiveFromLabel;
form fields operationType, amount, unit, effectiveFrom. States: loading skeleton; error alert.
```
