# افزودهٔ تصمیم‌های فنی و governance، فاز ۰

تاریخ ثبت: ۲۰۲۶-۱۲-۲۴. این افزوده تصمیم‌های D-47 تا D-50 را برای پیگیری مستقل ثبت می‌کند؛ اجرای کامل spec یا آماده‌بودن production را ادعا نمی‌کند.

## D-47 — دفتر طلا: idempotency و منع ماندهٔ منفی

هر ثبت حرکت با کلید در محدودهٔ سازمان+حساب یکتا است. درخواست تکراری با همان payload، همان movement را برمی‌گرداند؛ استفادهٔ مجدد از کلید با payload متفاوت با `IDEMPOTENCY_KEY_CONFLICT` رد می‌شود. ماندهٔ منفی هم در repository و هم با trigger دیتابیس رد می‌شود. PostgreSQL واقعی و هم‌زمانی در CI باید تأیید شود.

## D-48 — callback پرداخت: fail-closed روی مبلغ

callback موفق تنها وقتی پذیرفته می‌شود که مبلغ امن و صحیح باشد و با Payment و Invoice ذخیره‌شده برابر باشد، و paymentId خالی نباشد؛ در غیر این صورت `PAYMENT_VERIFICATION_MISMATCH` با 409. امضای provider و credential واقعی خارج از این تغییر است و blocker باقی می‌ماند.

## D-49 — سیاست شاخه‌ها و تاریخچه

`master` شاخهٔ پیش‌فرض است. `main` و شاخه‌های موجود حفظ می‌شوند؛ هیچ حذف branch و force-push مجاز نیست. ادغام `main` باید PR جداگانه با حفظ تاریخچه و CI کامل باشد و اختلاف workflow با مبنای نسخهٔ `master` حل شود.

## D-50 — سرویس‌های بیرونی و صداقت وضعیت

Fake، in-memory و placeholder credentials جای سرویس واقعی را نمی‌گیرند. پرداخت زنده، Redis/queue مشترک، Stitch، staging/load/SLO/DR، dashboard/alerts و policy/access تا دسترسی/شواهد واقعی باز می‌مانند. کد محلی یا CI اجرا‌نشده «تکمیل‌شده» گزارش نمی‌شود.
