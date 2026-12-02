# Gold Ledger & Financial Accounting

## 1. هدف

سیستم باید دو حقیقت مستقل ولی مرتبط را ثبت کند:

1. **دفتر وزنی/فلزی:** چه نوع فلزی، با چه وزن فیزیکی و عیاری، در مالکیت یا محل نگهداری چه کسی/کجاست؟
2. **دفتر مالی:** چه مبلغی، به چه واحد پولی، بابت چه معامله یا تعهدی، بدهکار/بستانکار چه کسی است؟

این دو دفتر نباید با یک عدد واحد جایگزین شوند. داشتن طلب ریالی به معنی مالکیت طلای فیزیکی نیست و داشتن طلای امانی به معنی پرداخت وجه نیست.

## 2. واحدهای محاسباتی

### پول

- واحد base: ریال (`IRR`).
- ذخیره مبلغ: integer BIGINT ریال.
- نمایش: کاربر می‌تواند ریال یا تومان را انتخاب کند؛ تبدیل نمایشی ۱۰ ریال = ۱ تومان در لایه presentation انجام شود، با برچسب واحد.
- همه APIها در فیلد مبلغ `amountRial` یا فیلد واضح معادل دریافت/ارسال کنند؛ مقدار مبهم `price` ممنوع.
- اگر در آینده واحد یا ارز دیگری لازم شد، ISO-like currency code و policy تبدیل مستقل داشته باشد؛ نسخه اول معامله ریالی است.

### وزن و عیار

- واحد وزن canonical: گرم (`g`).
- ذخیره: `NUMERIC(20,6)`.
- محاسبه: Decimal library و SQL numeric؛ هیچ float.
- عیار: `fineness` عدد صحیح بر مبنای 1000. نمایش کاربرپسند مانند 750/1000 یا 18 عیار از converter مرکزی.
- مقدارهای عیار معتبر از Rulebook/تنظیمات فعال و تاریخ‌دار گرفته شود.
- `grossWeightG`: وزن کل قطعه.
- `stoneAndNonMetalWeightG`: وزن سنگ و قطعات غیر فلزی.
- `netMetalWeightG`: وزن فلز در قطعه.
- `fineGoldEquivalentG`: معادل طلای خالص بر مبنای fineness.
- وزن سنگ/متعلقات از وزن فلز کم شود؛ مبنای وزن مشمول قیمت‌گذاری باید در Pricing Rule مشخص شود.

فرمول مرجع:

`fineGoldEquivalentG = netMetalWeightG × fineness / 1000`

در API و UI حاصل گرد شده را به‌عنوان داده اصلی ذخیره نکن؛ input، precision و rounding policy ذخیره شوند. محاسبه با Decimal و rounding rule نسخه‌دار انجام شود.

## 3. مدل حساب فلزی

`MetalAccount` حساب مقدار فلز است؛ مثل:
- مواد اولیه در خزانه اصلی.
- مواد در انبار خاص.
- نزد استادکار/پیمانکار.
- در جریان تولید.
- ضایعات قابل بازیافت.
- محصولات ساخته‌شده.
- امانی نزد سازمان دیگر.
- اختلاف/قرنطینه تا تعیین تکلیف.

هر حساب متعلق به یک سازمان است. موقعیت فیزیکی و مالکیت حقوقی را جدا مدل کن. کالای امانی که نزد سازمان است در موجودی فیزیکی نمایش داده می‌شود، اما دارایی مالک به حساب دارایی امانی/خارج از تملک سازمان ثبت می‌شود.

## 4. Metal Movement Journal

هر Movement دارای:
- `id`, `organizationId`, `movementNumber`, `movementType`, `sourceDocumentRef`, `occurredAt`, `postedAt`, `actorId`, `reason`, `status`, `idempotencyKey`.
- lineها: `metalAccountId`, `direction`, `physicalWeightG`, `fineness`, `fineGoldEquivalentG`, `quantity`, `lotRef`, `counterpartyRef`, `memo`.
- از وضعیت Draft به Posted برود؛ Posted immutable است.
- اصلاح با reversal کامل/جزئی و movement جدید انجام شود.
- جفت debit/credit در داخل دفتر مقدار با مجموع برابر fine-gold-equivalent حفظ شود، مگر transformation صریح.
- انواع `Receipt`, `Issue`, `Transfer`, `ProductionConsumption`, `ProductionOutput`, `ScrapReturn`, `Melting`, `PurityConversion`, `AssayAdjustment`, `Sale`, `Purchase`, `Consignment`, `Return`, `CountAdjustment` تعریف شوند.

## 5. Invariants دفتر وزنی

1. هیچ posted movement بدون organization، actor، source/reason، تاریخ و line معتبر وجود نداشته باشد.
2. برای Transfer معمولی، مجموع fine-gold-equivalent خروجی و ورودی برابر است.
3. تبدیل عیار/ذوب باید ورودی، خروجی، ضایعات/اتلاف، assay، پارامترها و approval جدا داشته باشد.
4. اختلاف conversion تا زمانی که ledger-approved نشده، به صورت unresolved variance نمایش داده شود.
5. وزن منفی در یک حساب مجاز نیست مگر policy خاص با permission و reason؛ پیش‌فرض block.
6. تغییر دستی موجودی با Update مستقیم ممنوع؛ فقط movement.
7. برای یک movement، اجرای مجدد همان idempotency key نتیجه قبلی را بازگرداند و ثبت تکراری نسازد.
8. balance با SUM ledger lines محاسبه شود یا cache versioned با امکان rebuild؛ cache منبع حقیقت نیست.
9. تمام movementها به یک سند یا reason قابل حسابرسی وصل باشند.
10. در پایان کار/سفارش، input، output، scrap و variance باید reconcile شوند؛ اختلاف بی‌دلیل قابل بستن نیست.

## 6. تحویل طلا به استادکار

1. Job Ticket صادر شود.
2. تحویل‌دهنده weigh/assay data را ثبت کند.
3. دریافت‌کننده مقدار را تأیید یا اختلاف ثبت کند.
4. بعد از تأیید، movement از حساب خزانه/مواد به حساب «نزد استادکار» ثبت شود.
5. هر برگشت/مصرف/ضایعات جداگانه ثبت و تأیید شود.
6. مانده استادکار بر مبنای ledger قابل مشاهده باشد.
7. اجرت در حساب مالی ثبت شود؛ تعهد اجرت از گردش طلا مستقل است.
8. تسویه استادکار یک سند financial و در صورت تحویل طلا یک سند gold ledger است؛ این دو با reference مرتبط‌اند، نه یک سند ترکیبی مبهم.

## 7. تولید، کسر ساخت و ضایعات

- مواد مصرفی به work order متصل باشد.
- خروجی سالم به انبار محصول وارد شود.
- سنگ/متعلقات با موجودی مستقل و مقدار/وزن مستقل ثبت شوند.
- خاک/براده و ضایعات بازیافتی در حساب ضایعات باشند.
- `expectedLoss` فقط تخمین است؛ `actualLoss` بر اساس مقدار اندازه‌گیری‌شده ثبت شود.
- مجاز بودن کسر/اتلاف بر اساس مرحله، محصول، عیار، فرایند و Rulebook سازمان تعریف شود.
- dashboard کسر ساخت را به شکل درصد و گرم و با مخرج مشخص نشان بدهد؛ «درصد کسر» بدون مبنای محاسبه ممنوع.
- variance از threshold سازمان عبور کرد، workflow تأیید/تحقیق فعال شود؛ threshold قابل تنظیم و audit باشد.

## 8. Assay و تغییر عیار

- assay شامل sample reference، tester/lab، method، result fineness، date، document، status و verifier است.
- نتیجه دستی باید منبع و actor داشته باشد و با برچسب دستی نمایش داده شود.
- سیستم هیچ عیاری را فقط از روی وزن حدس نمی‌زند.
- purity conversion/آلیاژسازی دارای input lots، output lots، target fineness، actual assay، additive components و mass balance است.
- mass conservation و fine-gold-equivalent reconciliation دو محاسبه جدا هستند؛ فرمول تبدیل به‌صورت policy نسخه‌دار پیاده شود.

## 9. حسابداری مالی دوطرفه

### ساختار

- Chart of Accounts در سطح سازمان/الگوی صنفی.
- Fiscal Year و Fiscal Period.
- Journal و Journal Lines.
- Party Subledger برای مشتری/تأمین‌کننده/استادکار.
- Cash/Bank/Receivable/Payable/Cheque.
- Cost Centers/Profit Centers در صورت فعال بودن.

### Invariants

- هر journal posted: مجموع debit = مجموع credit.
- هر line مبلغ صحیح ریال، account فعال، جهت و party معتبر داشته باشد.
- Journal در دوره بسته قابل ثبت نیست؛ بازگشایی دوره نیازمند permission و audit است.
- Posted journal حذف یا edit نمی‌شود؛ correction/reversal می‌سازد.
- فاکتور، رسید، پرداخت و journal باید با reference غیرمبهم مرتبط باشند.
- مانده از journal lines استخراج شود؛ cache فقط projection.
- سند مالی و سند طلایی همزمان در یک transaction فقط وقتی لازم است که invariant مشترک دامنه دارد؛ otherwise هر کدام context خود و cross-reference ثبت کنند.

## 10. بهای تمام‌شده

- روش costing در سطح سازمان قابل انتخاب باشد: weighted average و specific identification برای lot/قطعه یکتا. روش FIFO فقط پس از تحلیل نیاز و الزامات حسابداری به‌عنوان گزینه اضافه.
- ارزش فلز، اجرت مستقیم، سنگ/متعلقات، هزینه‌های سربار تخصیص‌یافته و هزینه‌های بیرونی جدا ثبت شوند.
- قیمت خرید/نرخ بازار snapshot با منبع و زمان ذخیره شود.
- موجودی به تفکیک فلز/عیار/lot/مالکیت جدا بماند.
- تغییر نرخ جاری روی بهای تمام‌شده یا فاکتور ثبت‌شده اثر ندارد.
- سود گزارش باید مبنای مشخص داشته باشد: فروش منهای بهای تمام‌شده و هزینه‌های منظورشده؛ سود قطعی، برآوردی و تحقق‌نیافته تفکیک شود.

## 11. چک و دریافت/پرداخت

- اسناد دریافت و پرداخت با روش (نقد، کارت، حواله، چک، سایر) و وضعیت مستقل.
- چک دارای صادرکننده/ذی‌نفع، بانک، شناسه صیادی در صورت کاربرد، مبلغ، سررسید، وضعیت و سوابق انتقال/وصول باشد.
- وضعیت چک از جدول state transition کنترل شود؛ تغییر وضعیت audit داشته باشد.
- اطلاعات بانکی در UI و log mask شوند.
- اتصال به سامانه بانکی در نسخه اول optional؛ بدون credential، ثبت دستی کنترل‌شده.

## 12. قیمت‌گذاری و فاکتور صنف طلا

Pricing components را جدا نگه دار:
- ارزش اصل فلز.
- ارزش سنگ/قطعات.
- اجرت ساخت.
- سود فروشنده.
- حق‌العمل/کارمزد در صورت کاربرد.
- مالیات/عوارض از Rulebook جاری.
- تخفیف، هزینه و مبلغ نهایی.

فیلدهای مربوط به قانون باید در invoice schema قابلیت تاریخ اثر، نسخه و نوع صورتحساب داشته باشند. نرخ VAT یا درصد سود را در کد ثابت نکن. اجزای فاکتور باید از هم قابل تفکیک و در خروجی‌های مجاز قابل ارائه باشند.

## 13. Reconciliation و گزارش

- روزانه/دوره‌ای balance هر حساب فلزی با شمارش واقعی reconcile شود.
- ثبت شمارش: شمارش‌کننده، تأییدکننده، زمان، مکان، ابزار/روش، مقدار ledger و مقدار واقعی.
- مغایرت به adjustment با reason تبدیل شود؛ مقدار ledger مستقیم edit نشود.
- حسابداری مالی Trial Balance، General Ledger، Party Ledger، Aging، Cash/Bank و سود و زیان ارائه دهد.
- گزارش وزنی شامل مانده حسب نوع فلز/عیار/حساب/مکان/استادکار و ریز گردش باشد.
