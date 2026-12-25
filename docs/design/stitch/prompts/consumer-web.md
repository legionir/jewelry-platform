# پرامپت‌های صفحه‌به‌صفحه — `consumer-web` (اپ مصرف‌کننده)

> قبل از هر پرامپت، متن `00-master-style.md` را بفرستید و تصویر قالب تأییدشدهٔ صفحهٔ اول را پیوست کنید.
> تصویر پیوست هر صفحه: `docs/audit/ui-screenshots/consumer-web/desktop/<page>.png` (فقط برای محتوا و ساختار، نه استایل).

---

## 1. login — ورود با کد یک‌بارمصرف (`/login`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/login.png`
- **پرامپت:**
```text
Design the "ورود" screen for the consumer shopping app, matching the master template style exactly.
Layout: centered single card (max-width 420px) on the page background, with the app logo/mark
("جواهریار" consumer brand) above the card; no sidebar on this screen.
Card content:
- H1 "ورود | ثبت‌نام" + muted subtitle "شماره موبایل خود را وارد کنید تا کد تأیید برایتان ارسال شود."
- Step 1: field "شماره موبایل" (Tel=inputmode tel, placeholder ۰۹۱۲۳۴۵۶۷۸۹), primary button
  "دریافت کد تأیید" full-width.
- Step 2 (hidden by default, <!-- STEP: otp -->): field "کد تأیید" (6-digit, inputmode numeric),
  primary button "تأیید و ورود", ghost text-button "ویرایش شماره".
- Error alert variant above the button (soft danger) for wrong code, plus loading state on the
  button (spinner + disabled "در حال ارسال…").
- Small muted footer link "مشاهدهٔ کاتالوگ بدون ورود".
Dynamic hooks: data-field="phone", "code", "errorMessage"; data-repeat="none".
Keep decorative SVG minimal (gold line mark only).
```

## 2. dashboard — خانه (`/dashboard`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/dashboard.png`
- **پرامپت:**
```text
Design the consumer "خانه" dashboard screen with an identical shell to the master template.
Content inside main:
- Page header H1 "خانه" + subtitle "خلاصهٔ سفارش‌ها، علاقه‌مندی‌ها و استعلام‌های شما" + primary
  header action "مشاهدهٔ کاتالوگ" (link to catalog).
- KPI row: 3 stat cards in a responsive grid (minmax 200px): "سفارش‌های فعال" (value 2, delta
  "۲ مورد در حال پردازش"), "علاقه‌مندی‌ها" (value ۵), "استعلام‌های باز" (value ۱). Each card has
  label (data-field) + 24px value (data-field) + muted delta; gold 3px top bar on each.
- Section card "سفارش‌های اخیر" with a compact table: columns شماره سفارش / وضعیت (soft badge) /
  مبلغ / تاریخ; 3 data rows; footer text link "همهٔ سفارش‌ها".
- Section card "پیشنهاد برای شما" with 3 product cards in a grid (image 4:3 data-field="imageUrl",
  title, sku mono 12px, price) + link "کاتالوگ".
Dynamic hooks: data-repeat="orders", data-repeat="suggestions"; empty/loading states for both lists.
```

## 3. orders — سفارش‌های من (`/orders`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/orders.png`
- **پرامپت:**
```text
Design the "سفارش‌های من" list screen matching the master template.
Content inside main:
- Page header H1 "سفارش‌ها" + subtitle "وضعیت سفارش‌ها و پرداخت‌های شما" + secondary header
  action "به‌روزرسانی".
- One card containing a filter form-row (field "جست‌وجوی شماره سفارش", field "وضعیت" select with
  options همه/در انتظار پرداخت/پرداخت‌شده/لغوشده + secondary button "اعمال فیلتر") then the table.
- Table columns: شماره سفارش (mono), تعداد اقلام, مبلغ کل (Rial), وضعیت (soft badge), تاریخ ثبت
  (Jalali), عملیات (text link "مشاهده"). 4 sample rows; status badge colors: pending warning,
  paid success, cancelled danger.
- Each row may show a primary small button "پرداخت" for unpaid orders inside the actions cell.
- Inline error alert (soft danger) above the table; empty state card with title "سفارشی ثبت نشده است."
  and hint. Loading state = 3 skeleton rows.
Dynamic hooks: data-repeat="orders" on each <tr>; fields number, itemCount, totalLabel, statusLabel,
statusVariant, createdAtLabel, payLabel, detailLink.
```

## 4. catalog — کاتالوگ عمومی (`/catalog`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/catalog.png`
- **پرامپت:**
```text
Design the "کاتالوگ عمومی" product catalog screen matching the master template.
Content inside main:
- Page header H1 "کاتالوگ" + subtitle "جست‌وجو و مرور محصولات" + header action secondary "فیلترها".
- Filter card: flat form-row inside a card with fields: "جست‌وجو" (search input, placeholder نام یا
  شناسه محصول), "دسته‌بندی" select, "برند" select, secondary button "اعمال", ghost button "پاک‌کردن".
- Result summary line: "۲۴ محصول" muted 12px.
- Product grid: responsive grid of 3 columns on desktop, 2 on tablet, 1 on mobile; each item is
  an <a class="product-card"> with: image frame aspect-ratio 4/3 (img data-field="imageUrl", or
  placeholder block "بدون تصویر" with surface-sunken background and dashed border), then title
  (data-field="name"), sku in mono 12px muted (data-field="sku"), meta lines 12px muted:
  "دسته: …" and "برند: … • دسته‌بندی: …", spec line "وزن ۵.۲ گرم • عیار ۷۵۰" (data-field="specLabel"),
  and optional "۳ واریانت". Cards: surface, 1px border, radius 16, 12px padding, hover border-strong
  + shadow, focus ring primary. Repeat 6 cards with realistic jewelry products (انگشتر، گردنبند،
  دستبند، گوشواره، سرویس، زنجیر).
Dynamic hooks: data-repeat="items" on each product-card; fields name, sku, familyName, brandName,
categoryName, specLabel, variantsCount, imageUrl.
States: loading = 3 skeleton product cards; empty = card "محصولی یافت نشد" + hint; error = alert.
```

## 5. product-detail — جزئیات محصول (`/catalog/:sku`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/product-detail.png`
- **پرامپت:**
```text
Design the "جزئیات محصول" screen matching the master template.
Content inside main:
- Small breadcrumb "کاتالوگ / <sku>" at top, then a text link "← بازگشت به کاتالوگ" (primary-strong,
  no underline, underline on hover).
- Two-column layout on desktop (60/40, single column on mobile):
  Left column (media card): large image frame 4:3 with img data-field="imageUrl" or placeholder
  "بدون تصویر"; below it a row of 3 thumbnail squares (repeat, data-repeat="gallery").
  Right column (info card): H1 product name (24–32px), sku mono muted, meta row with brand and
  category chips (soft pills), price/weight/fineness summary list as label/value rows, then a
  block "واریانت‌ها" with 3 selectable pill rows (each: weight/fineness + price + availability
  badge in stock/out of stock), and action buttons: primary "ثبت استعلام", secondary "افزودن به
  علاقه‌مندی‌ها" (with heart icon), ghost "مشاهدهٔ فروشندگان".
- Card "فروشندگان این محصول" with 3 seller rows (name, city, link "مشاهده فروشنده").
Dynamic hooks: fields name, sku, brandName, categoryName, priceLabel, weightLabel, finenessLabel,
description; data-repeat="variants", data-repeat="sellers", data-repeat="gallery".
States: loading skeleton for both columns; error alert.
```

## 6. sellers — فروشندگان (`/sellers`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/sellers.png`
- **پرامپت:**
```text
Design the "فروشندگان" search screen matching the master template.
Content inside main:
- Page header H1 "فروشندگان" + subtitle "جست‌وجوی فروشندگان بر اساس نام، شهر و قابلیت. فقط
  اطلاعات عمومی نمایش داده می‌شود."
- Card with flat form-row: "جست‌وجوی نام" input, "شهر" input/select, "قابلیت" select (همه / فروش
  آنلاین / ساخت سفارشی / تعمیرات), primary button "جست‌وجو".
- Muted result count line "نتایج (۳)".
- Seller grid (2 columns desktop, 1 mobile): each card is an <a class="seller-card"> with avatar
  circle (initial letter), name (data-field="displayName"), city + capabilities as muted meta with
  soft chips, short description line, and footer text link "مشاهده و ثبت استعلام". Repeat 3.
Dynamic hooks: data-repeat="sellers"; fields displayName, city, capabilities, description.
States: loading = 2 skeleton cards; empty = "فروشنده‌ای یافت نشد" with hint; error alert.
```

## 7. seller-detail — پروفایل فروشنده (`/sellers/:id`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/seller-detail.png`
- **پرامپت:**
```text
Design the "پروفایل فروشنده" screen matching the master template.
Content inside main:
- Breadcrumb "فروشندگان / <name>", text link "← بازگشت به فروشندگان".
- Header section inside a card: avatar circle, H1 display name, city and capabilities chips,
  contact/address rows (label/value), and primary button "ثبت استعلام" aligned to the header end.
- Card "اطلاعات فروشگاه": label/value rows (شهر، قابلیت‌ها، درباره) + optional "ساعت کاری".
- If the seller has products: card "محصولات این فروشنده" with product cards grid (same product-card
  pattern as catalog, 3 columns) and empty hint otherwise.
- If inquiries are allowed: small note "با ثبت استعلام، درخواست شما به فروشنده ارسال می‌شود."
Dynamic hooks: fields displayName, city, capabilities, about, phone; data-repeat="products",
data-repeat="capabilities". States: loading skeleton; error alert; not-found empty state.
```

## 8. inquiry — استعلام‌ها (`/inquiry`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/inquiry.png`
- **پرامپت:**
```text
Design the "استعلام" screen matching the master template.
Content inside main:
- Page header H1 "استعلام‌ها" + subtitle "ثبت استعلام از فروشندگان و پیگیری پاسخ‌ها".
- Top action card "ثبت استعلام جدید": flat form-row fields "فروشنده" (select), "صندوق فروشنده"
  select, "توضیحات" input, primary button "ثبت استعلام".
- List card "استعلام‌های ثبت‌شده": table columns شماره / فروشنده / وضعیت (soft badge: در انتظار
  پاسخ warning، پاسخ داده‌شده success، لغوشده danger) / تاریخ ثبت / عملیات (text link "مشاهده").
  3 sample rows. Empty state "استعلامی ثبت نشده است." with hint. Loading skeleton rows.
Dynamic hooks: data-repeat="inquiries"; fields number, sellerName, statusLabel, statusVariant,
createdAtLabel; form fields sellerId, sellerBoxId, note. Error alert above list.
```

## 9. favorites — علاقه‌مندی‌ها (`/favorites`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/consumer-web/desktop/favorites.png`
- **پرامپت:**
```text
Design the "علاقه‌مندی‌ها" screen matching the master template.
Content inside main:
- Page header H1 "علاقه‌مندی‌ها" + subtitle "محصولاتی که ذخیره کرده‌اید" + header secondary
  action "به‌روزرسانی".
- Top card "افزودن علاقه‌مندی": flat form-row with one field "شناسه محصول (SKU)" (placeholder
  sku-...) + primary button "افزودن".
- List header line "فهرست (۳)".
- Grid of 3 product-card items (image 4:3 or placeholder, title, sku mono, price meta) each with a
  small ghost danger button "حذف" at the bottom (outside the link area) and a text link "مشاهده".
- Empty state card "لیست علاقه‌مندی‌ها خالی است." with hint and CTA "رفتن به کاتالوگ".
Dynamic hooks: data-repeat="items"; fields sku, name, imageUrl, priceLabel; add form field sku.
States: loading = 2 skeleton cards; error alert.
```
