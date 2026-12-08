# End-to-End Acceptance Scenarios

این سناریوها معیار رفتاری محصول‌اند و باید به تست E2E/Integration تبدیل شوند. متن‌ها مستقل از پیاده‌سازی هستند؛ هر scenario حداقل یک مثبت و یک حالت خطا دارد.

## 1. عضویت و جداسازی سازمان

### Scenario: یک کاربر در دو کسب‌وکار

Given کاربر U عضو سازمان A به‌عنوان Accountant است و عضو سازمان B به‌عنوان Sales Manager
When کاربر در Manufacturer App سازمان A را انتخاب می‌کند
Then فقط permissionهای Accountant سازمان A فعال است
When کاربر سازمان B را انتخاب می‌کند
Then permissionهای Sales Manager سازمان B اعمال می‌شود
And داده‌های A در context سازمان B قابل query نیستند

### Scenario: دسترسی غیرمجاز با تغییر شناسه

Given کاربر عضو سازمان A است
And سند X متعلق به سازمان B است
When کاربر شناسه سند X یا organization ID را در URL/body دستکاری می‌کند
Then API داده سند را افشا نمی‌کند
And درخواست با پاسخ امن 403 یا 404 رد می‌شود
And رخداد امنیتی قابل بررسی ثبت می‌شود

## 2. دفتر وزنی و استادکار

### Scenario: تحویل فلز به استادکار

Given سازمان A حساب خزانه با 100.000000 گرم طلای fineness=750 دارد
And Job Ticket برای استادکار K باز است
When مسئول مجاز 10.000000 گرم با fineness=750 تحویل می‌دهد
And استادکار دریافت را تأیید می‌کند
Then موجودی حساب خزانه 90.000000 گرم می‌شود
And حساب نزد استادکار 10.000000 گرم می‌شود
And fine-gold-equivalent در انتقال حفظ می‌شود
And movement به Job Ticket متصل است

### Scenario: اختلاف در دریافت

Given تحویل 10.000000 گرم ثبت شده است
When استادکار 9.990000 گرم را تأیید می‌کند
Then movement نهایی خودکار post نمی‌شود
And quantity discrepancy با وضعیت Disputed ثبت می‌شود
And مقدار اختلاف، actor و زمان مشخص است
And فقط کاربر مجاز می‌تواند reconciliation را resolve کند

### Scenario: برگشت مواد و ضایعات

Given 10 گرم فلز به استادکار تحویل شده است
When 8.500000 گرم محصول/خروجی و 1.000000 گرم ضایعات برگشتی ثبت می‌شود
Then remaining variance برابر 0.500000 گرم نشان داده می‌شود
And سفارش تا ثبت علت/تأیید اختلاف قابل بستن نیست
And خروجی، ضایعات و variance در حساب‌های مجزا ثبت شده‌اند

## 3. سند مالی

### Scenario: صدور فاکتور و دفتر کل

Given سازمان دارای fiscal period باز و حساب‌های فعال است
When کاربر مجاز فاکتور را ثبت و Post می‌کند
Then journal متوازن ایجاد می‌شود
And invoice snapshot قیمت/عیار/وزن/rule version دارد
And تغییر نرخ جاری فاکتور را تغییر نمی‌دهد

### Scenario: اصلاح سند ثبت‌شده

Given فاکتور F در وضعیت Posted است
When کاربر تلاش می‌کند line فاکتور F را تغییر دهد
Then API عملیات را رد می‌کند
When کاربر سند اصلاحی با reference به F ایجاد می‌کند
Then اثر اصلاحی در دفتر مالی/وزنی قابل ردیابی است

## 4. سفارش بین تولیدکننده و بنکدار

### Scenario: خرید از کاتالوگ

Given تولیدکننده A رابطه فعال و catalog share با بنکدار B دارد
And SKU-1 public-to-B و قابل سفارش است
When B سفارش خرید شامل 20 عدد SKU-1 ارسال می‌کند
Then سفارش در A به Submitted و در B به Sent قابل مشاهده است
And A فقط اطلاعات لازم سفارش را دریافت می‌کند
And قیمت همکاری دیگر مشتریان A افشا نمی‌شود

### Scenario: پذیرش و دریافت جزئی

Given سفارش 20 عددی پذیرفته شده است
When A تعداد 12 عدد را ارسال می‌کند
And B تعداد 10 عدد را تأیید دریافت و 2 عدد را Disputed می‌کند
Then fulfilled quantity برابر 10 است
And disputed quantity برابر 2 است
And remaining quantity و وضعیت سفارش درست محاسبه می‌شوند
And سند فروشنده و رسید خریدار مستقل باقی می‌مانند

## 5. کیفی

### Scenario: توافق بدون تحویل

Given دو طرف بر معامله توافق کرده‌اند
When معامله به Accepted تغییر می‌کند اما تحویل فیزیکی ثبت نشده است
Then موجودی فلزی هیچ طرف تغییر نمی‌کند
When تحویل فیزیکی با وزن/عیار و تأیید لازم ثبت می‌شود
Then movementهای مستقل در هر سازمان با trade reference ایجاد می‌شوند

### Scenario: اختلاف عیار

Given فروشنده fineness=750 اعلام کرده است
When خریدار assay متفاوت و مستند ثبت می‌کند
Then trade به Disputed می‌رود
And موجودی/اسناد قبلی بدون correction تغییر نمی‌کنند

## 6. فروشگاه و مصرف‌کننده

### Scenario: POS و مرجوعی جزئی

Given طلافروش کالای قابل فروش دارد
When فروشنده فاکتور را با Price Breakdown صادر می‌کند
Then قیمت، نرخ، rule version و وزن snapshot می‌شوند
When بخشی از فروش با سند مرجوعی برگشت داده می‌شود
Then اثر موجودی/مالی/وزنی متناسب ثبت می‌شود
And سند اولیه immutable باقی می‌ماند

### Scenario: انتشار عمومی

Given طلافروش یک SKU را برای نمایش عمومی publish می‌کند
When مصرف‌کننده جست‌وجو می‌کند
Then فقط public fields نمایش داده می‌شوند
And private cost، قیمت خرید، موجودی دقیق خصوصی و مانده حساب نمایش داده نمی‌شود
When فروشنده listing را unpublish می‌کند
Then صفحه عمومی و search result در SLA پاک‌سازی حذف می‌شوند

## 7. مهاجرت

### Scenario: CSV dry-run

Given فایل معتبر CSV شامل طرف حساب، کالا و مانده افتتاحیه است
When کاربر mapping انجام می‌دهد و Dry Run می‌زند
Then هیچ رکورد عملیاتی ایجاد یا تغییر نمی‌کند
And تمام validation errors با row/field مشخص می‌شوند

### Scenario: commit و تکرار

Given dry-run بدون خطای blocking تأیید شده است
When کاربر batch را commit می‌کند
Then رکوردها به شکل idempotent وارد می‌شوند
When همان batch با همان identity مجدداً commit می‌شود
Then رکورد تکراری ایجاد نمی‌شود
And reconciliation totals حفظ می‌شوند

## 8. Subscription

### Scenario: اشتراک موفق

Given سازمان در Trialing است
When پلن پولی انتخاب و درگاه SaaS پرداخت را تأیید می‌کند
Then subscription فعال می‌شود
And entitlement در backend فعال می‌شود
And receipt مربوط به اشتراک صادر می‌شود
And هیچ journal یا ledger معامله تجاری ساخته نمی‌شود

### Scenario: اشتراک منقضی

Given subscription از GracePeriod به Suspended رفته است
When کاربر تلاش می‌کند قابلیت paid را write کند
Then API براساس entitlement رد می‌کند
But read/export داده سازمان طبق policy در دسترس می‌ماند

## 9. ایمنی و پایداری

### Scenario: OTP replay

Given OTP یک بار با موفقیت مصرف شده است
When همان OTP دوباره ارسال می‌شود
Then verification رد می‌شود

### Scenario: job retry

Given job ارسال اعلان در provider timeout می‌شود
When worker retry می‌کند
Then business command دوباره اجرا نمی‌شود
And notification delivery status با attemptها ثبت می‌شود

### Scenario: restore

Given backup رمزنگاری‌شده معتبر موجود است
When restore drill در محیط ایزوله اجرا می‌شود
Then database و فایل‌های مرتبط بازیابی می‌شوند
And نتیجه integrity check و زمان restore ثبت می‌شود
