# پرامپت‌های صفحه‌به‌صفحه — `keifi-web` (اتحادیه/صنف)

> قبل از هر پرامپت، متن `00-master-style.md` را بفرستید و تصویر قالب تأییدشدهٔ صفحهٔ اول را پیوست کنید.
> تصویر پیوست هر صفحه: `docs/audit/ui-screenshots/keifi-web/desktop/<page>.png` (فقط برای محتوا و ساختار، نه استایل).

---

## 1. login — ورود (`/login`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/keifi-web/desktop/login.png`
- **پرامپت:**
```text
Design the "ورود" screen for the union (keifi) panel, identical in style to the master template.
Shared login pattern: centered card max-width 420px on page background, brand mark
"جواهریار | اتحادیه" above, no sidebar. Content: H1 "ورود | ثبت‌نام", subtitle "شماره موبایل خود را
وارد کنید تا کد تأیید برایتان ارسال شود.", field "شماره موبایل" (tel), primary full-width "دریافت
کد تأیید"; hidden step 2 field "کد تأیید" + primary "تأیید و ورود" + ghost "ویرایش شماره"; error
alert (soft danger); loading state on button. Dynamic hooks: data-field="phone", "code", "errorMessage".
```

## 2. dashboard — داشبورد (`/dashboard`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/keifi-web/desktop/dashboard.png`
- **پرامپت:**
```text
Design the keifi "داشبورد" screen matching the master template.
Content inside main:
- Page header H1 "داشبورد" + subtitle "خلاصهٔ معاملات کیفی، قالب‌ها و تعمیرات" + header primary
  action "معامله جدید".
- KPI grid: 4 stat cards: "معاملات فعال" (۳), "قالب‌های فعال" (۲), "تعمیرات باز" (۲), "ارزش معاملات
  (ریال)" (۴۵۰٬۰۰۰٬۰۰۰).
- Two-column section: Card "آخرین معاملات" compact table (کد / طرفین / وزن / وضعیت badge / تاریخ)
  3 rows + link "همهٔ معاملات"; Card "اقدام‌های سریع" with 2×2 action tiles: "معامله جدید", "قالب
  جدید", "ثبت معاملهٔ صندوق", "پذیرش تعمیر".
Dynamic hooks: data-repeat="kpis", data-repeat="trades", data-repeat="quickActions". States: loading
skeleton; error alert.
```

## 3. trade-templates — قالب‌های معاملات (`/trade-templates`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/keifi-web/desktop/trade-templates.png`
- **پرامپت:**
```text
Design the "قالب‌های صنفی معاملات" screen matching the master template.
Content inside main:
- Page header H1 "قالب‌های معاملات" + subtitle "قالب‌های صنفی معاملات کیفی؛ هر معامله از یک قالب
  فعال ساخته می‌شود." + header primary "قالب جدید".
- Top card "قالب جدید": flat form-row fields "نام قالب", "نوع" select (خرید / فروش / تبدیل),
  "توضیحات", primary button "ایجاد قالب".
- Card "فهرست قالب‌ها": table columns نام / نوع / وضعیت badge (فعال success، غیرفعال muted) /
  تعداد معاملات / عملیات (small secondary "فعال‌سازی" یا "غیرفعال‌سازی" + text link "مشاهده"). 3 rows.
Dynamic hooks: data-repeat="templates"; fields name, typeLabel, activeLabel, isActive,
tradesCount. States: loading skeleton; empty "قالبی ثبت نشده است."; error alert.
```

## 4. trades — معاملات (`/trades`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/keifi-web/desktop/trades.png`
- **پرامپت:**
```text
Design the "معاملات" screen matching the master template.
Content inside main:
- Page header H1 "معاملات" + subtitle "ثبت معامله، تأیید طرف مقابل و تحویل وزن‌شده با عیار مشخص." +
  header primary "معامله جدید".
- Card "معاملهٔ جدید" (collapsible-looking header): flat form-row fields "قالب" select, "طرف اول"
  input, "طرف دوم" input, "وزن (گرم)" input, "عیار" input, primary "ثبت معامله".
- Card "فهرست معاملات": table columns کد (mono) / قالب / طرفین / وزن / عیار / وضعیت badge (ثبت‌شده،
  تأییدشده، تحویل‌شده، لغوشده) / عملیات (small secondary "تأیید طرف مقابل" + ghost "تحویل" + ghost
  "لغو"). 4 rows.
Dynamic hooks: data-repeat="trades"; fields code, templateName, parties, weightLabel, finenessLabel,
statusLabel, statusVariant. States: loading skeleton; empty state; error alert.
```

## 5. pos — صندوق صنفی (`/pos`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/keifi-web/desktop/pos.png`
- **پرامپت:**
```text
Design the keifi "صندوق" screen matching the master template.
Content inside main:
- Page header H1 "صندوق صنفی" + subtitle "ثبت فروش، مرجوعی و تبدیل با مبلغ کل و نرخ لحظه‌ای." +
  header secondary "فهرست تراکنش‌ها".
- Card "تراکنش جدید": flat form-row fields "نوع تراکنش" select (فروش / مرجوعی / تبدیل), "مبلغ کل
  (ریال)", "نرخ لحظه‌ای (ریال)", primary "ثبت تراکنش".
- Card "فهرست تراکنش‌ها": table columns شماره / نوع / مبلغ / نرخ / وضعیت badge / زمان / عملیات
  (ghost "جزئیات"). 4 rows.
Dynamic hooks: data-repeat="transactions"; fields number, typeLabel, amountLabel, rateLabel,
statusLabel, statusVariant, timeLabel. States: loading skeleton; empty state "تراکنشی ثبت نشده
است."; error alert.
```

## 6. repairs — تعمیرات صنفی (`/repairs`)

- **تصویر پیوست:** `docs/audit/ui-screenshots/keifi-web/desktop/repairs.png`
- **پرامپت:**
```text
Design the keifi "تعمیرات" screen matching the master template.
Content inside main:
- Page header H1 "تعمیرات" + subtitle "ثبت سفارش تعمیر یا ساخت و پیگیری وضعیت تا تحویل." + header
  primary "سفارش جدید".
- Card "سفارش جدید": flat form-row fields "مشتری", "کالا", "شرح", primary "ثبت سفارش".
- Card "فهرست سفارش‌ها": table columns شماره / مشتری / کالا / وضعیت badge (پذیرش‌شده / در تعمیر /
  آماده تحویل / تحویل‌شده) / تاریخ / عملیات (small secondary "تغییر وضعیت" + ghost "جزئیات"). 3 rows.
Dynamic hooks: data-repeat="repairs"; fields code, customerName, itemTitle, statusLabel,
statusVariant, dateLabel. States: loading skeleton; empty state; error alert.
```
