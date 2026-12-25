# پرامپت‌های صفحه‌به‌صفحه — `retailer-web` (اپ خرده‌فروش)

> قبل از هر پرامپت، متن `00-master-style.md` را بفرستید و تصویر قالب تأییدشدهٔ صفحهٔ اول را پیوست کنید.
> تصویر پیوست هر صفحه: `docs/audit/ui-screenshots/retailer-web/desktop/<page>.png` (فقط برای محتوا و ساختار، نه استایل).

---

## 1. login — ورود (`/login`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/login.png`
- **پرامپت:**
```text
Design the "ورود" screen for the retailer panel, identical in style to the master template.
Same layout as the shared login pattern: centered card max-width 420px on page background,
brand mark "جواهریار | خرده‌فروش" above, no sidebar.
Content: H1 "ورود | ثبت‌نام", subtitle "شماره موبایل خود را وارد کنید تا کد تأیید برایتان ارسال شود.",
field "شماره موبایل" (tel), primary full-width "دریافت کد تأیید"; hidden step 2 field "کد تأیید"
+ primary "تأیید و ورود" + ghost "ویرایش شماره"; error alert (soft danger) above button;
loading state on button. Dynamic hooks: data-field="phone", "code", "errorMessage".
```

## 2. dashboard — داشبورد (`/dashboard`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/dashboard.png`
- **پرامپت:**
```text
Design the retailer "داشبورد" screen matching the master template.
Content inside main:
- Page header H1 "داشبورد" + subtitle "خلاصهٔ فروش امروز و وضعیت فروشگاه" + header primary
  action "فروش جدید" (link to POS) + secondary "گزارش مالی".
- KPI grid: 4 stat cards (minmax 200px, auto-fit): "فروش امروز" (۱۲٬۵۰۰٬۰۰۰ ریال), "تعداد فاکتور"
  (۷), "مرجوعی امروز" (۱), "موجودی طلا (گرم)" (۲۴۰). Each: 3px gold top bar, 12px muted label,
  24px semibold value, muted delta.
- Two-column section (desktop 1fr 1fr, mobile stacked):
  Card "آخرین فروش‌ها" with compact table (شماره / مبلغ / وضعیت badge / زمان) 3 rows + link
  "همهٔ فروش‌ها".
  Card "اقدام‌های سریع" with a 2×2 grid of soft action tiles: "ثبت فروش", "پذیرش تعمیر",
  "سفارش ساخت", "مدیریت محصولات" — each tile: icon circle + label + muted hint, surface-sunken
  hover.
Dynamic hooks: data-repeat="kpis", data-repeat="sales", data-repeat="quickActions".
States: loading skeleton for KPIs and table; error alert.
```

## 3. pos — صندوق فروش (`/pos`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/pos.png`
- **پرامپت:**
```text
Design the "صندوق فروش" (POS) screen matching the master template.
Content inside main:
- Page header H1 "صندوق فروش" + subtitle "ثبت فروش حضوری طلا و جواهر: مبلغ کل و نرخ لحظه‌ای،
  صدور تراکنش." + header secondary "فروش‌های ثبت‌شده" anchor.
- Card "فروش جدید": flat form-row with fields "نوع تراکنش" select (فروش / مرجوعی / تبدیل), "مبلغ کل
  (ریال)" input inputmode decimal placeholder ۱۲٬۵۰۰٬۰۰۰, "نرخ لحظه‌ای (ریال)" input, "اجرت" optional;
  primary button "ثبت فروش" (start-aligned desktop, full-width mobile).
- Card "فروش‌های ثبت‌شده": table columns شماره فاکتور (mono) / نوع / مبلغ / نرخ / وضعیت badge / زمان /
  عملیات (small secondary button "مرجوعی" + ghost "جزئیات"). 4 sample rows; one refunded with danger
  badge. Empty state "فروشی ثبت نشده است."; loading skeleton; error alert above table.
Dynamic hooks: data-repeat="sales"; fields number, typeLabel, amountLabel, rateLabel, statusLabel,
statusVariant, timeLabel; form fields type, amount, rate, fee.
```

## 4. refunds — مرجوعی‌ها (`/refunds`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/refunds.png`
- **پرامپت:**
```text
Design the "مرجوعی‌ها" screen matching the master template.
Content inside main:
- Page header H1 "مرجوعی‌ها" + subtitle "ثبت و پیگیری مرجوعی و تبدیل فروش‌ها" + header secondary
  "به‌روزرسانی".
- Card "ثبت مرجوعی": flat form-row fields "شماره فاکتور فروش" input, "مبلغ مرجوعی (ریال)" input,
  "دلیل" input, primary button "ثبت مرجوعی".
- Card "فهرست مرجوعی‌ها": table columns شماره / فاکتور / مبلغ / دلیل / وضعیت badge (در انتظار warning،
  تأییدشده success، ردشده danger) / تاریخ / عملیات (text link "مشاهده"). 3 rows.
Dynamic hooks: data-repeat="refunds"; form fields saleId, amount, reason.
States: loading skeleton; empty "مرجوعی ثبت نشده است."; error alert.
```

## 5. repairs — تعمیرات (`/repairs`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/repairs.png`
- **پرامپت:**
```text
Design the "تعمیرات" screen matching the master template.
Content inside main:
- Page header H1 "تعمیرات" + subtitle "پذیرش و پیگیری تعمیرات مشتری با گردش وضعیت." + header
  primary "ثبت جدید".
- Card "فهرست تعمیرات": filter form-row (field "وضعیت" select: همه / پذیرش‌شده / در تعمیر / آماده
  تحویل / تحویل‌شده, secondary "اعمال فیلتر"), then table columns شماره / مشتری / کالا / وضعیت badge
  / تاریخ پذیرش / عملیات (small buttons "تغییر وضعیت" secondary + "جزئیات" ghost). 4 rows.
- Empty state "تعمیری ثبت نشده است." with CTA "ثبت تعمیر جدید".
Dynamic hooks: data-repeat="repairs"; fields code, customerName, itemTitle, statusLabel,
statusVariant, receivedAtLabel. States: loading skeleton; error alert.
```

## 6. custom-orders — سفارش‌های ساخت (`/custom-orders`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/custom-orders.png`
- **پرامپت:**
```text
Design the "سفارش ساخت" screen matching the master template.
Content inside main:
- Page header H1 "سفارش ساخت" + subtitle "ثبت سفارش ساخت سفارشی مشتری و پیگیری تا تحویل." + header
  primary "ثبت جدید".
- Card "فهرست سفارش‌ها": table columns شماره / مشتری / شرح کالا / وضعیت badge (ثبت‌شده، در ساخت،
  آماده تحویل، تحویل‌شده) / موعد تحویل (Jalali) / عملیات (small secondary "تغییر وضعیت" + ghost
  "جزئیات"). 3 rows.
- Empty state "سفارش ساختی ثبت نشده است."; loading skeleton; error alert.
Dynamic hooks: data-repeat="customOrders"; fields code, customerName, description, statusLabel,
statusVariant, dueDateLabel.
```

## 7. purchases — خریدها (`/purchases`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/purchases.png`
- **پرامپت:**
```text
Design the "خریدها" screen matching the master template.
Content inside main:
- Page header H1 "خریدها" + subtitle "ثبت خرید از بنکداران و پیگیری دریافت" + header primary
  "خرید جدید" + secondary "تأمین‌کنندگان".
- Card "فهرست خریدها": table columns شماره فاکتور / تأمین‌کننده / مبلغ / وضعیت badge (ثبت‌شده،
  ناقص، تکمیل‌شده، لغوشده) / تاریخ / عملیات (text link "مشاهده" + small secondary "دریافت کالا"). 3 rows.
Dynamic hooks: data-repeat="purchases"; fields code, supplierName, amountLabel, statusLabel,
statusVariant, dateLabel. States: loading skeleton; empty state; error alert.
```

## 8. catalog — ویترین محصولات (`/catalog`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/catalog.png`
- **پرامپت:**
```text
Design the "ویترین محصولات" screen matching the master template.
Content inside main:
- Page header H1 "ویترین محصولات" + subtitle "جست‌وجو در کاتالوگ عمومی محصولات (بدون اطلاعات
  خصوصی)."
- Card with flat form-row: field "جست‌وجو" (placeholder نام یا شناسه), "خانواده" select, "دسته‌بندی"
  select, secondary button "جست‌وجو".
- Card with table columns تصویر (40px square thumb or placeholder) / نام / SKU (mono) / برند / دسته /
  وزن / عملیات (text link "مشاهده"). 4 rows.
- Empty state "محصولی یافت نشد."; loading skeleton; error alert.
Dynamic hooks: data-repeat="items"; fields imageUrl, name, sku, brandName, categoryName,
weightLabel.
```

## 9. products — مدیریت محصولات (`/products`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/products.png`
- **پرامپت:**
```text
Design the "محصولات" screen matching the master template.
Content inside main:
- Page header H1 "محصولات" + subtitle "مدیریت خانواده‌ها، طرح‌ها و واحدهای فروش (نمای خصوصی
  سازمان)." + header primary action "محصول جدید" (link to /products/new) + header link
  "برندها و دسته‌بندی‌ها".
- A 3-column tab strip (خانواده‌ها / طرح‌ها / واحدهای فروش), active tab primary underline.
- Under the active tab (خانواده‌ها): card with table columns کد / نام / توضیح / تعداد طرح‌ها / عملیات
  (text link "مشاهده"). 3 rows.
- A second card "افزودن خانواده" with flat form-row: کد, نام, توضیح, primary "افزودن".
- For طرح‌ها tab: same table style (خانواده / طرح / وزن / عیار / عملیات) + add form.
- For واحدهای فروش tab: select design + table of SKUs (نام / SKU / وزن / عیار / عملیات "مشاهده").
Dynamic hooks: data-repeat="families", data-repeat="designs", data-repeat="skus"; tabs are static
buttons with data-field="activeTab". States: loading skeleton; empty per tab; error alert.
```

## 10. product-new — محصول جدید (`/products/new`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/product-new.png`
- **پرامپت:**
```text
Design the "محصول جدید" form screen matching the master template.
Content inside main:
- Breadcrumb "محصولات / محصول جدید"; text link "← بازگشت به فهرست" (link style) + text link
  "مدیریت برندها و دسته‌بندی‌ها".
- Page header H1 "محصول جدید" + subtitle "خانواده، طرح و واحد فروش را در یک گام ثبت کنید؛ سپس
  تصویر و جزئیات را در صفحه محصول تکمیل کنید."
- Card "خانواده": flat form-row fields کد خانواده, نام خانواده + secondary/primary "افزودن".
- Card "طرح": flat form-row fields کد طرح, نام طرح, وزن (گرم), عیار + button "افزودن".
- Card "برند و دسته‌بندی": select برند + select دسته‌بندی + text link "مدیریت برندها و دسته‌بندی‌ها".
- Card "واحد فروش": select طرح + fields کد SKU, وزن, عیار + primary "ثبت SKU".
- Sticky-looking footer action bar at the end of the form (inside a card): secondary "انصراف",
  primary "ذخیره و ادامه".
Dynamic hooks: form fields with data-field names; no data-repeat; error alert above actions.
States: disabled/loading state on primary button; error alert variant.
```

## 11. brands — برندها و دسته‌بندی‌ها (`/products/brands`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/brands.png`
- **پرامپت:**
```text
Design the "برندها و دسته‌بندی‌ها" screen matching the master template.
Content inside main:
- Breadcrumb "محصولات / برندها و دسته‌بندی‌ها"; page header H1 "برندها و دسته‌بندی‌ها" + subtitle
  "هر محصول یک دسته‌بندی دارد و هر دسته‌بندی به یک برند تعلق دارد." +
  text link "← بازگشت به محصولات".
- Two-column desktop layout (1fr 1fr, stacked mobile):
  Card "برندها": table columns نام / توضیح / عملیات (text link "مشاهده") + add form-row (نام برند +
  secondary "افزودن برند").
  Card "دسته‌بندی‌ها": table columns نام / برند / عملیات + add form-row (نام دسته‌بندی + select برند
  + primary "افزودن دسته‌بندی").
Dynamic hooks: data-repeat="brands", data-repeat="categories"; fields name, description, brandName.
States: loading skeleton; empty state per card; error alert.
```

## 12. product-detail — جزئیات محصول (`/products/:id`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/product-detail.png`
- **پرامپت:**
```text
Design the "جزئیات محصول" screen (retailer) matching the master template.
Content inside main:
- Breadcrumb "محصولات / <sku>"; text link "← بازگشت به محصولات" (link back-link); page header H1
  product name + sku mono muted + status badge (منتشرشده success / پیش‌نویس warning) + header
  primary action "انتشار در ویترین".
- Two-column desktop (60/40, stacked mobile):
  Main column cards: "مشخصات فنی" label/value rows (وزن، عیار، جنس، ابعاد، توضیحات); "واریانت‌ها"
  table (SKU / وزن / عیار / قیمت / عملیات "ویرایش") with 3 rows; "تصاویر محصول" thumbnail grid
  (4 squares with add tile + dashed border); "شناسه انطباق" label/value card.
  Side column card: "انتشار در ویترین" with checkbox toggle + helper text + secondary button
  "ذخیره وضعیت"; card "اقدامات" with text links (ویرایش محصول، حذف تصویر).
Dynamic hooks: fields name, sku, statusLabel, statusVariant, weightLabel, finenessLabel,
complianceId; data-repeat="variants", data-repeat="images".
States: loading skeleton; error alert.
```

## 13. finance — مالی (`/finance`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/retailer-web/desktop/finance.png`
- **پرامپت:**
```text
Design the "مالی" screen matching the master template.
Content inside main:
- Page header H1 "مالی" + subtitle "جمع‌بندی فروش، مرجوعی/تبدیل و خالص صندوق از تراکنش‌های واقعی."
  + header secondary "به‌روزرسانی".
- KPI grid: 4 stat cards: "فروش کل" (۱۲٬۵۰۰٬۰۰۰ ریال), "مرجوعی" (۵۰۰٬۰۰۰ ریال), "تبدیل" (۰),
  "خالص صندوق" (۱۲٬۰۰۰٬۰۰۰ ریال).
- Two cards side by side or stacked: Card "فروش به تفکیک روز" — table (تاریخ / تعداد / فروش / مرجوعی /
  خالص) 4 rows; Card "تراکنش‌های اخیر" — table (شماره / نوع / مبلغ / وضعیت badge / زمان) 3 rows.
Dynamic hooks: data-repeat="dailySales", data-repeat="transactions", data-repeat="kpis".
States: loading skeleton; empty state "تراکنشی ثبت نشده است."; error alert.
```
