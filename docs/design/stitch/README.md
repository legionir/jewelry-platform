# بستهٔ پرامپت‌های Stitch برای همهٔ صفحات (۶۰ مسیر / ۶ اپ)

مرجع طراحی کدنما: `docs/design/reference/reference.css` و `docs/design/reference/retailer.html`.
پوشهٔ اسکرین‌شات فعلی برای هر صفحه: `docs/audit/ui-screenshots/<app>/desktop/<page>.png`
(و نسخهٔ موبایل در `mobile/<page>.png`).

## روش کار (به ترتیب)

1. **پرامپت مادر** (`00-master-style.md`) را یک‌بار در ابتدای هر صفحه برای Stitch بفرستید؛ تصویر قالب تأییدشدهٔ صفحهٔ اول را هم پیوست کنید. این متن تضمین می‌کند Stitch استایل را عوض نکند و خروجی برای داینامیک‌سازی آماده باشد.
2. از فایل اپ مربوطه (`prompts/<app>.md`) پرامپت صفحه را **به‌صورت جداگانه** بفرستید و اسکرین‌شات همان صفحه را پیوست کنید. تصویر فعلی فقط مرجع «چه محتوایی دارد» است، نه مرجع استایل.
3. بعد از تأیید قالب هر صفحه، سورس HTML خروجی را در `docs/design/stitch/screens/<app>/<page>.html` ذخیره کنید تا برای تبدیل به قالب Angular استفاده شود.
4. تبدیل به داینامیک: هر `data-repeat` → حلقهٔ `@for`/`*ngFor`؛ هر `data-field` → binding به سیگنال/فیلد کامپوننت؛ کلاس‌ها و ساختار HTML حفظ می‌شوند و CSS با توکن‌های `tokens.css` جایگزین می‌شود.

## ترتیب پیشنهادی صفحات

- **فاز ۱ (قالب مادر + یک اپ کامل):** `consumer-web`: login → dashboard → orders → catalog → product-detail → sellers → seller-detail → inquiry → favorites
- **فاز ۲:** `retailer-web` (۱۳ صفحه) و `keifi-web` (۶ صفحه)
- **فاز ۳:** `manufacturer-web` (۱۲ صفحه)
- **فاز ۴:** `wholesaler-web` (۷ صفحه) و `platform-admin-web` (۱۳ صفحه)

> نکته: صفحهٔ اول هر اپ (`login`) همان الگوی مشترک ورود با کد یک‌بارمصرف است؛ اگر قالب login ساخته شد، بقیهٔ اپ‌ها همان را با لوگوی اپ استفاده می‌کنند.

## فایل‌ها

- `00-master-style.md` — پرامپت مادر + چک‌لیست کیفیت
- `prompts/consumer-web.md`
- `prompts/retailer-web.md`
- `prompts/keifi-web.md`
- `prompts/manufacturer-web.md`
- `prompts/wholesaler-web.md`
- `prompts/platform-admin-web.md`

## وضعیت اتصال Stitch

- در نشست جاری، ابزارهای `stitch2` در کاتالوگ ابزار من ظاهر نمی‌شوند؛ در `~/.perch/mcp.json` سرور `googleapis` با آدرس `https://stitch.googleapis.com/mcp` ثبت است ولی ابزارش به این نشست داده نشده. در `.perch/mcp.json` پروژه فقط `playwright` هست.
- به‌محض در دسترس قرار گرفتن ابزار Stitch (یا اتصال `googleapis`/`stitch2` در همین نشست)، پرامپت‌های همین فایل‌ها یکی‌یکی ارسال می‌شوند و خروجی HTML ذخیره و داینامیک می‌شود.
