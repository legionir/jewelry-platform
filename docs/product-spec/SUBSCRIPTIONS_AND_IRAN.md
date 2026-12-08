# SaaS Subscription, Iran Localization & Compliance

## 1. Subscription-only Business Model

تمام درآمد پلتفرم از اشتراک نرم‌افزار است. ایجاد هر قابلیت درآمدی وابسته به معاملات اعضا ممنوع است.

### Plans

- پلن‌ها قابل تنظیم از Platform Admin.
- دوره billing: ماهانه/سالانه.
- ویژگی‌ها از entitlement code کنترل شوند.
- limits: تعداد کاربر، شعبه، انبار، حجم فایل، ماژول، مدت نگهداری و سطح گزارش.
- پلن صنفی می‌تواند template داشته باشد؛ یک Organization می‌تواند چند capability داشته باشد و entitlement ترکیبی طبق subscription plan تعیین شود.
- trial با زمان شروع/پایان و محدودیت قابل تنظیم.
- grace period فقط طبق policy ثبت‌شده.
- upgrade immediate با prorate policy نسخه‌دار؛ downgrade از دوره بعد یا طبق policy روشن.
- cancel at period end و cancellation immediate با دلیل.
- renewal invoice قبل/هنگام سررسید ایجاد شود.
- payment retry، failed payment، grace، suspended و reactivated state machine داشته باشند.

### Subscription States

`Trialing`, `Active`, `PastDue`, `GracePeriod`, `Suspended`, `Cancelled`, `Expired`.

### Billing Rules

- مبلغ به ریال integer.
- قیمت پلن با effective date.
- پرداخت از درگاه SaaS Provider Adapter؛ callback باید signature/verification رسمی داشته باشد.
- callback idempotent و amount/reference verify شود.
- پرداخت ناموفق اشتراک نباید اسناد تجاری/حسابداری سازمان را حذف یا دستکاری کند.
- در پایان اشتراک، دسترسی write به قابلیت‌های paid طبق policy محدود شود؛ read/export اطلاعات سازمان و امکان تمدید باید حفظ شود.
- دوره اشتراک هرگز بر اساس وزن یا مبلغ معاملات کاربران محاسبه نشود.
- Platform Revenue Report فقط فروش اشتراک را گزارش کند.

## 2. Iran Localization

- زبان: `fa-IR`.
- timezone: `Asia/Tehran`.
- UI RTL-native.
- تقویم پیش‌فرض شمسی/Jalali؛ ذخیره/انتقال backend با ISO/Gregorian UTC.
- مبدل تاریخ مرکزی و تست‌شده؛ تبدیل سال کبیسه و ابتدای/انتهای روز تست شود.
- شماره موبایل ایران normalize به E.164 با پشتیبانی ورودی فارسی/عربی/لاتین.
- کد ملی/شناسه ملی فقط با validator مناسب و در صورت نیاز قانونی؛ validation format جای استعلام رسمی نیست.
- نشانی بر اساس استان/شهر/کد پستی قابل تنظیم.
- پول پایه ریال؛ نمایش تومان قابل تنظیم.
- وزن گرم و اعشار دقیق.
- اعداد فارسی در UI، اما export/API و شناسه‌ها normalization امن و قابل کپی داشته باشند.
- روز کاری/تعطیلات و موعدهای سررسید از Calendar Policy قابل پیکربندی باشند.

## 3. قوانین مالیاتی و صورتحساب طلا

سیستم باید جزءهای مالی صورتحساب را جدا و قابل نسخه‌بندی نگه دارد؛ از جمله اصل طلا/فلز، اجرت ساخت، سود فروشنده و حق‌العمل در صورت کاربرد، تخفیف و مالیات/عوارض. ماده ۲۶ قانون مالیات بر ارزش افزوده و گزارش‌های اجرایی جاری صنف طلا بر تفکیک اجزای ارزش و ثبت عملیات در سامانه مؤدیان دلالت دارند؛ قبل از فعال‌سازی، متن رسمی قانون، آخرین دستورالعمل، الگوی صورتحساب و الزامات جاری را از منابع رسمی کنترل کن.

قواعد اجباری پیاده‌سازی:
- درصد VAT، مبنای مشمول، معافیت و قالب صورتحساب را در source code ثابت نکن.
- `TaxRule` دارای jurisdiction، document type، component base، rate، effective_from/to، source reference، version و approval باشد.
- هر فاکتور snapshot rule version و محاسبات را نگه دارد.
- tax calculation service pure، unit-tested و deterministic باشد.
- خروجی الکترونیکی فقط از طریق adapter نسخه‌دار و بر اساس schema/امضای رسمی فعال شود.
- وضعیت submission، tracking ID، rejection code و retry ثبت شود.
- خطای سامانه رسمی نباید باعث ثبت دوباره فاکتور یا تغییر سند posted شود.
- در صورت نامشخص بودن الزام قانونی، خروجی قانونی را خاموش کن ولی مدل داده را حفظ کن.

## 4. استاندارد و شناسایی مصنوعات

- داده‌های مربوط به کد سازنده، عیار حک‌شده، نشان/استاندارد، شماره مجوز و گواهی را با status و source نگهداری کن.
- Standard 2132 و الزامات جاری نشان عیار/کد شناسایی باید پیش از release از سازمان ملی استاندارد و منابع رسمی کنترل شود.
- پلتفرم حق صدور یا تضمین کد شناسایی، نشان استاندارد یا گواهی عیار ندارد.
- محصول عمومی فقط عبارت «اطلاعات ثبت‌شده توسط فروشنده» یا وضعیت verification واقعی را نمایش دهد.
- تصویر مهر/کد به‌تنهایی verification رسمی محسوب نشود.

## 5. حریم خصوصی و داده‌های کسب‌وکار

- محرمانگی دفتر مالی، دفتر وزنی، مشتریان، قیمت همکاری، حاشیه سود، حجم خرید و داده استادکار اصل است.
- هر نوع اشتراک‌گذاری با سازمان دیگر نیازمند relationship و scope consent است.
- مصرف‌کننده فقط public fields را ببیند.
- درخواست حذف/خروجی داده، retention و legal hold از طریق policy قابل اجرا باشد.
- پلتفرم داده را برای تبلیغات شخص ثالث یا فروش داده استفاده نکند.
- استفاده آماری ناشناس فقط بعد از aggregation، حذف شناسه و policy شفاف امکان‌پذیر باشد.

## 6. منابع حقوقی و کنترل تغییر

در تاریخ تهیه این specification، منابع عمومی زیر برای شروع راستی‌آزمایی بررسی شده‌اند. این فهرست جایگزین مشاوره حقوقی یا متن رسمی جاری نیست:

- سازمان امور مالیاتی ایران: https://www.tax.gov.ir/ و درگاه خدمات: https://my.tax.gov.ir/
- روزنامه رسمی جمهوری اسلامی ایران: https://www.rrk.ir/
- مجلس شورای اسلامی / سامانه قوانین و مقررات: https://rc.majlis.ir/
- سازمان ملی استاندارد ایران: https://www.inso.gov.ir/
- گزارش مورخ ۱۴۰۵/۰۲/۲۲ درباره تکالیف مالیاتی صنف طلا و اشاره به ماده ۲۶ و تفکیک اجزای صورتحساب: https://tasnimnews.ir/fa/news/1405/02/22/3589127/
- گزارش مورخ ۱۴۰۵/۰۷/۱۱ درباره استاندارد ۲۱۳۲، عیار و کد شناسایی مصنوعات: https://www.tasnimnews.ir/fa/news/1405/07/11/3712518/

فرایند کنترل:
1. قبل از فعال‌سازی compliance integration، متن رسمی قانون و آخرین نسخه schema را از منبع رسمی دانلود/ثبت کن.
2. تاریخ انتشار، تاریخ اجرا، مرجع صادرکننده و version را ثبت کن.
3. هر rule دارای effective date و source document باشد.
4. تغییر قانون با migration داده و rule version جدید اعمال شود؛ گذشته را retroactive تغییر نده مگر الزام رسمی صریح.
5. Legal review status را در admin نشان بده: `unverified`, `reviewed`, `approved`, `superseded`.
6. هیچ صفحه‌ای ادعای «کاملاً منطبق با قوانین» نکند مگر evidence و تأیید حقوقی به‌روز وجود داشته باشد.

## 7. Provider Adapters

- SMS: interface، template، rate limit، retry، delivery status و Fake Provider.
- Payment gateway: فقط subscription; callback signature verification، reconciliation و duplicate prevention.
- Tax: adapter جدا با schema version و credentials امن.
- Rate feed: منبع نرخ طلا با timestamp؛ بدون provider، ورود دستی مجاز با برچسب.
- Calendar/holiday: provider یا فایل config versioned.
- هیچ Provider واقعی بدون قرارداد، credential و تست integration ادعا نشود.
