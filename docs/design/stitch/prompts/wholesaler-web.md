# پرامپت‌های صفحه‌به‌صفحه — `wholesaler-web` (بنکدار)

> قبل از هر پرامپت، متن `00-master-style.md` را بفرستید و تصویر قالب تأییدشدهٔ صفحهٔ اول را پیوست کنید.
> تصویر پیوست هر صفحه: `docs/audit/ui-screenshots/wholesaler-web/desktop/<page>.png` (فقط برای محتوا و ساختار، نه استایل).

---

## 1. login — ورود (`/login`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/login.png`
- **پرامپت:**
```text
Design the "ورود" screen for the wholesaler panel, identical in style to the master template.
Shared login pattern: centered card max-width 420px on page background, brand mark
"جواهریار | بنکدار" above, no sidebar. Content: H1 "ورود | ثبت‌نام", subtitle "شماره موبایل خود را
وارد کنید تا کد تأیید برایتان ارسال شود.", field "شماره موبایل" (tel), primary full-width "دریافت
کد تأیید"; hidden step 2 field "کد تأیید" + primary "تأیید و ورود" + ghost "ویرایش شماره"; error
alert (soft danger); loading state on button. Dynamic hooks: data-field="phone", "code", "errorMessage".
```

## 2. dashboard — داشبورد (`/dashboard`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/dashboard.png`
- **پرامپت:**
```text
Design the wholesaler "داشبورد" screen matching the master template.
Content inside main:
- Page header H1 "داشبورد" + subtitle "خلاصهٔ درخواست‌های خرید، پیش‌فاکتورها، سفارش‌ها و محموله‌ها" +
  header primary "ثبت درخواست خرید".
- KPI grid: 4 stat cards: "درخواست‌های باز" (۲), "پیش‌فاکتور در انتظار" (۱), "سفارش‌های خرید باز" (۲),
  "محموله‌های در راه" (۱).
- Two-column section: Card "آخرین سفارش‌های خرید" compact table (کد / تأمین‌کننده / مبلغ / وضعیت
  badge) 3 rows + link "همهٔ سفارش‌ها"; Card "اقدام‌های سریع" 2×2 tiles: "درخواست خرید", "پیش‌فاکتور",
  "سفارش خرید", "ثبت محموله".
Dynamic hooks: data-repeat="kpis", data-repeat="purchaseOrders", data-repeat="quickActions". States:
loading skeleton; error alert.
```

## 3. rfqs — درخواست‌های خرید (`/rfqs`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/rfqs.png`
- **پرامپت:**
```text
Design the "درخواست‌های خرید (RFQ)" screen matching the master template.
Content inside main:
- Page header H1 "درخواست‌های خرید (RFQ)" + subtitle "ثبت درخواست خرید از تأمین‌کننده و پیگیری
  وضعیت ارسال/لغو." + header primary "ثبت درخواست جدید".
- Card "ثبت درخواست جدید": flat form-row fields "کد درخواست", "سازمان منبع" select, "اقلام"
  (repeatable line row: شرح + تعداد + وزن + remove icon button, plus text link "افزودن قلم"),
  primary "ثبت درخواست".
- Card "فهرست درخواست‌ها": table columns کد (mono) / سازمان منبع / تعداد اقلام / وضعیت badge
  (پیش‌نویس، ارسال‌شده، لغوشده) / تاریخ / عملیات (small secondary "ارسال" + ghost "لغو" + text link
  "مشاهده"). 4 rows.
Dynamic hooks: data-repeat="rfqs", data-repeat="rfqLines"; fields code, sourceOrgName, linesCount,
statusLabel, statusVariant, dateLabel. States: loading skeleton; empty "درخواستی ثبت نشده است.";
error alert.
```

## 4. quotations — پیش‌فاکتورها (`/quotations`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/quotations.png`
- **پرامپت:**
```text
Design the "پیش‌فاکتورها" screen matching the master template.
Content inside main:
- Page header H1 "پیش‌فاکتورها" + subtitle "صدور پیش‌فاکتور برای درخواست خرید و پذیرش/رد آن‌ها." +
  header primary "صدور پیش‌فاکتور".
- Card "صدور پیش‌فاکتور برای RFQ": flat form-row fields "درخواست خرید" select, "مبلغ کل (ریال)",
  "مدت اعتبار (روز)", primary "صدور".
- Card "فهرست پیش‌فاکتورها": table columns شماره / درخواست / مبلغ / وضعیت badge (ارسال‌شده، پذیرفته‌شده
  success، ردشده danger، منقضی warning) / اعتبار تا / عملیات (small secondary "پذیرش" + ghost "رد" +
  text link "مشاهده"). 4 rows.
Dynamic hooks: data-repeat="quotations"; fields number, rfqCode, amountLabel, statusLabel,
statusVariant, validUntilLabel. States: loading skeleton; empty state; error alert.
```

## 5. purchase-orders — سفارش‌های خرید (`/purchase-orders`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/purchase-orders.png`
- **پرامپت:**
```text
Design the "سفارش‌های خرید" screen (wholesaler) matching the master template.
Content inside main:
- Page header H1 "سفارش‌های خرید" + subtitle "ثبت سفارش از تأمین‌کننده، دریافت جزئی کالا و مرجوعی با
  محاسبه باقی‌مانده." + header primary "ثبت سفارش جدید".
- Card "ثبت سفارش جدید": flat form-row fields "تأمین‌کننده" select, "شرح اقلام", "مبلغ (ریال)",
  primary "ثبت سفارش".
- Card "فهرست سفارش‌ها": table columns کد (mono) / تأمین‌کننده / مبلغ / وضعیت badge (ثبت‌شده، ناقص،
  تکمیل‌شده، لغوشده) / تاریخ / عملیات (text link "جزئیات"). 4 rows.
- Detail panel below when a row is selected: card titled "جزئیات سفارش <code>" with label/value rows
  (تأمین‌کننده، وضعیت، باقی‌مانده) and a table of lines (شرح / سفارش / دریافت‌شده / باقی‌مانده /
  مرجوعی) + inline receive form ("مقدار دریافت" + small secondary "ثبت دریافت") + inline return form
  ("مقدار مرجوعی" + small ghost danger "ثبت مرجوعی").
Dynamic hooks: data-repeat="orders", data-repeat="lines"; fields code, supplierName, amountLabel,
statusLabel, statusVariant, dateLabel, orderedLabel, receivedLabel, remainingLabel. States: loading
skeleton; empty "سفارشی ثبت نشده است."; error alert.
```

## 6. sales-orders — سفارش‌های فروش (`/sales-orders`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/sales-orders.png`
- **پرامپت:**
```text
Design the "سفارش‌های فروش" screen matching the master template.
Content inside main:
- Page header H1 "سفارش‌های فروش" + subtitle "نمای فروشنده از سفارش‌های دوطرفه به‌همراه ارجاع تجاری
  به سفارش خرید." + header secondary "به‌روزرسانی".
- Card "فهرست سفارش‌ها": table columns کد (mono) / خریدار / مبلغ / وضعیت badge (ثبت‌شده، تأییدشده،
  ارسال‌شده، تکمیل‌شده، لغوشده) / سفارش خرید مرجع (mono muted) / تاریخ / عملیات (small secondary
  "تغییر وضعیت" + ghost "جزئیات"). 4 rows.
Dynamic hooks: data-repeat="salesOrders"; fields code, buyerName, amountLabel, statusLabel,
statusVariant, referencePoCode, dateLabel. States: loading skeleton; empty state; error alert.
```

## 7. shipments — محموله‌ها (`/shipments`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/wholesaler-web/desktop/shipments.png`
- **پرامپت:**
```text
Design the "محموله‌ها" screen matching the master template.
Content inside main:
- Page header H1 "محموله‌ها" + subtitle "ثبت محموله برای سفارش فروش، پیگیری ارسال جزئی و مرجوعی." +
  header primary "ثبت محموله جدید".
- Card "ثبت محموله جدید": flat form-row fields "سفارش فروش" select, "شرح اقلام", "تعداد بسته",
  "مبلغ (ریال)", primary "ثبت محموله".
- Card "فهرست محموله‌ها": table columns کد (mono) / سفارش فروش / اقلام / وضعیت badge (آماده ارسال،
  ارسال‌شده، تحویل‌شده، مرجوعی) / تعداد بسته / تاریخ / عملیات (small secondary "ارسال" + ghost
  "جزئیات"/"مرجوعی"). 4 rows.
Dynamic hooks: data-repeat="shipments"; fields code, salesOrderCode, itemsLabel, statusLabel,
statusVariant, packagesCount, dateLabel. States: loading skeleton; empty "محموله‌ای ثبت نشده است.";
error alert.
```
