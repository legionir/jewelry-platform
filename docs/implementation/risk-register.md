# Risk Register — JIP

| # | ریسک | اثر | احتمال | شدت | کاهش / برنامه |
|---|---|---|---|---|---|
| R1 | نسخه Node محیط (24.13.0) با هدف spec (26 LTS) ناسازگار است | build/dependencyها ممکن است با نسخه هدف هم‌خوان نباشند | قطعی (فعلاً) | متوسط | ADR در Phase 1: ارتقا به 26 یا ثبت انحراف و تست سازگاری روی 24 |
| R2 | Git نصب نیست | commit، branch، CI و بازبینی تغییرات غیرممکن | قطعی | بالا | نصب git پیش از P0.4؛ تا آن زمان فقط تغییر patch-ready |
| R3 | Docker نصب نیست | compose (PG/Redis/MinIO) و Testcontainers اجرا نمی‌شوند | قطعی | بالا | نصب Docker Desktop یا جایگزین؛ تست‌های integration تا آن زمان با fake/محلی |
| R4 | نبود credential سرویس‌های خارجی (SMS/پرداخت/tax/rate) | قابلیت‌های واقعی غیرقابل فعال‌سازی | بالا | متوسط | Adapter contract + Fake Provider + Feature Flag + مستند اتصال |
| R5 | انطباق قانونی/مالیاتی ایران (ماده ۲۶، صورتحساب الکترونیکی، استاندارد ۲۱۳۲) | ریسک حقوقی در صورت حدس قاعده | متوسط | بالا | Rulebook نسخه‌دار + منبع رسمی + Legal review status + Feature Flag خاموش تا تأیید |
| R6 | دقت مالی/وزنی | خطای حسابداری/دفتر وزنی | متوسط | بالا | integer ریال، NUMERIC(20,6)، Decimal، ممنوعیت float، تست invariant |
| R7 | نشت داده بین tenantها | نقض محرمانگی | متوسط | بسیار بالا | organization_id + RLS + SET LOCAL + تست cross-tenant برای هر resource حساس |
| R8 | نسخه‌های Angular/Node در زمان اجرا تغییر کنند | نیاز به ارتقا/lockfile جدید | متوسط | متوسط | کنترل منابع رسمی در آغاز هر فاز و ثبت در versions.md |
| R9 | سقف ۶۰۰ خط فایل رعایت نشود | بدهی ساختاری | متوسط | کم | CI gate با check-file-lines.mjs + fixture fail |
| R10 | وابستگی به منابع خبری ثانویه برای قوانین | فعال‌سازی قاعده نادرست | متوسط | بالا | قاعده از خبر فعال نشود؛ فقط منبع رسمی + تاریخ اجرا |

| R11 | دفتر طلا: هم‌زمانی/اجرای trigger روی PostgreSQL واقعی هنوز در CI تأیید نشده | ثبت دوباره یا برداشت بیش از مانده | متوسط | بالا | اجرای migration 049 و تست idempotency/overdraw با role `jip_app` در CI؛ عدم انتشار تا سبزشدن gate |
| R12 | callback پرداخت هنوز provider-agnostic است و امضای واقعی/credential ندارد | callback جعلی یا تأیید مبلغ از adapter ناموثوق | بالا | بسیار بالا | نگه‌داشتن blocker باز؛ پیاده‌سازی adapter رسمی و امضا فقط با قرارداد provider، secrets و sandbox tests |
| R13 | `main` سه commit یکتا و workflow متفاوت دارد | حذف ناخواستهٔ history یا برگشت CI ناقص | متوسط | بالا | integration PR مجزا، حفظ merge history، حل conflict با حفظ master gates و اجرای کامل CI |
| R14 | shared Redis، dashboard/alerts و staging/SLO موجود نیستند | رفتار چندنمونه‌ای و آمادگی عملیات اثبات‌نشده | بالا | بالا | blocker عملیاتی باقی بماند؛ از نتایج in-memory/load smoke برای بستن استفاده نشود |
