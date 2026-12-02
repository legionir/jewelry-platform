# Import Engine & Legacy Migration

## 1. هدف

مهاجرت باید مانع اصلی جایگزینی نرم‌افزارهای فعلی را کاهش دهد. انتقال اولیه، تطبیق داده، و همگام‌سازی مستمر سه قابلیت متفاوت‌اند؛ نسخه اول مهاجرت یک‌باره کنترل‌شده را کامل می‌کند. اتصال دوطرفه real-time با سیستم قدیمی فقط برای adapterهایی که قرارداد و مجوز دارند توسعه می‌یابد.

## 2. فرمت‌های نسخه اول

الزامی:
- CSV با encoding detection و انتخاب encoding دستی.
- XLSX با تشخیص sheet/header و mapping.
- JSON با schema version مشخص برای import/export خود پلتفرم.

قابل توسعه:
- SQL dump/backup فقط با نسخه و schema شناخته‌شده و اجرای sandboxed.
- DBF/XML یا فرمت اختصاصی فقط بعد از دریافت نمونه مجاز و ساخت adapter مستقل.
- اتصال مستقیم به live database نرم‌افزار قدیمی پیش‌فرض ممنوع؛ فقط با قرارداد و credential امن.

## 3. Adapter Architecture

```text
Import Orchestrator
  ├─ File Intake & Safety Scan
  ├─ Source Detector
  ├─ Source Adapter Registry
  │    ├─ GenericCsvAdapter
  │    ├─ GenericXlsxAdapter
  │    ├─ HoloAdapter (when format verified)
  │    ├─ ZarinGarAdapter (when format verified)
  │    ├─ MosabbehAdapter (when format verified)
  │    └─ Other adapters added from authorized fixtures
  ├─ Canonical Mapping Layer
  ├─ Validation & Duplicate Detection
  ├─ Preview / Dry Run
  ├─ Import Commit
  └─ Reconciliation Report
```

هر adapter باید مستقل باشد و contract مشترک را پیاده کند: `detect`, `inspect`, `map`, `validate`, `normalize`, `preview`. Adapter نباید Domain Repository را مستقیم صدا بزند؛ خروجی canonical command تولید کند و Application Use Case آن را اعمال کند.

## 4. موجودیت‌های قابل مهاجرت

- organization profile و اطلاعات پایه.
- طرف حساب/مشتری/تأمین‌کننده/استادکار.
- کالا، گروه، SKU و barcode.
- موجودی افتتاحیه به تفکیک انبار/مالکیت/عیار.
- مانده افتتاحیه مشتری/تأمین‌کننده.
- سرفصل‌های حساب و مانده افتتاحیه.
- اسناد فروش/خرید و پرداخت‌های تاریخی در صورت mapping معتبر.
- چک‌های باز و وضعیت جاری.
- سفارش‌های باز و تعهدات باز.
- سوابق تولید و طلای نزد استادکار در صورت وجود داده قابل تطبیق.

داده‌ای که معنی آن قابل تشخیص نیست نباید با حدس تبدیل شود؛ در quarantine قرار بگیرد و به کاربر گزارش شود.

## 5. Workflow مهاجرت

1. Create Import Batch با tenant و source type.
2. Upload file، محاسبه SHA-256، scan و ذخیره private.
3. Detect encoding، sheets، headers، date/decimal separators و schema signature.
4. Preview تعداد رکوردها و نمونه داده masking شده.
5. Mapping wizard: فیلد مبدا به canonical field، واحد، تاریخ، رقم و rule.
6. Validate: required، format، duplicate، reference، balance، weight، account code و date.
7. Dry-run: هیچ داده عملیاتی نوشته نشود؛ نتیجه دقیق شامل insert/update/skip/error.
8. User mapping را تأیید کند و validation summary ببیند.
9. Commit در chunkهای کنترل‌شده، idempotent و resumable.
10. Reconciliation: تعداد، مجموع وزن، مانده طرف حساب و تراز مالی منبع/مقصد مقایسه شود.
11. سازمان report را تأیید کند؛ مهاجرت complete شود.
12. در صورت خطا، reverse batch یا correction plan اجرا شود؛ رکورد committed بی‌سند حذف نشود.

## 6. Data Mapping

- نام فیلد مبدا، sheet/table، نوع، sample، mapping target و transform function ثبت شود.
- تبدیل تومان به ریال، تاریخ شمسی به تاریخ استاندارد، جداکننده اعشار و ارقام فارسی explicit باشد.
- واحد وزن و مبنای عیار اجباری است؛ اگر source نامشخص است import متوقف در validation و نیاز به mapping دستی.
- مبلغ‌های منفی، وزن منفی، تاریخ نامعتبر و رکورد تکراری سیاست قابل تنظیم و گزارش‌شده دارند.
- شماره سند اصلی source reference خود را حفظ کند.
- شناسه‌های خارجی در `external_references` با source system و tenant نگهداری شوند.
- import historical invoices می‌تواند read-only historical document باشد؛ نباید سند را بی‌دلیل دوباره به دفتر مالی جاری post کند.

## 7. Duplicate Detection

کلیدهای احتمالی:
- phone normalized برای party/contact (با تأیید ادغام).
- external ID از منبع.
- document type + number + fiscal year.
- SKU/code + organization.
- fingerprint از نام/موبایل/کد ملی فقط با policy privacy و permission.

سیستم باید duplicate candidate را نشان دهد؛ خودکار اشخاص/حساب‌ها را بدون تأیید ادغام نکند.

## 8. Reconciliation

گزارش لازم:
- source row count، imported، skipped، rejected.
- parties count و unresolved references.
- opening balance per party/account.
- total debit/credit.
- gold physical weight by fineness/account/location.
- inventory quantity/value by SKU.
- open cheques/orders and due dates.
- source total vs target total و delta.
- علت و وضعیت هر delta.

برای مهاجرت دفاتر مالی و وزنی، شرط Complete شدن تطبیق برابر بودن totals طبق precision source/target یا ثبت و تأیید اختلاف مستند است.

## 9. Migration Security

- فایل private و محدود به tenant و uploader.
- malware scan hook و محدودیت size/extension/signature.
- عدم اجرای macro، script، formula یا SQL file واردشده.
- SQL dump فقط در sandbox و parser/restore container ایزوله، بدون network و با resource limit.
- داده پیش‌نمایش sensitive mask شود.
- file hash و source mapping version نگهداری شود.
- export/import هر دو permission و audit داشته باشند.

## 10. Legacy Sync (Future-ready)

- Adapterها از interface مستقل Provider استفاده کنند.
- برای sync دوطرفه باید field ownership، conflict strategy، cursor/watermark، idempotency و deletion policy تعیین شود.
- پلتفرم نباید source of truth مبهم بسازد؛ مالک هر field در integration contract مشخص باشد.
- نسخه اول فقط import یک‌باره و export استاندارد را کامل کند؛ sync را Feature Flag خاموش نگه دار تا قرارداد واقعی وجود داشته باشد.

## 11. Adapter Readiness و معیار پذیرش

- برای هر adapter ادعای پشتیبانی فقط وقتی مجاز است که fixture قانونی/مجاز و anonymized، schema note، mapping و golden test داشته باشد.
- حداقل یک CSV و یک XLSX واقعی ساختگی/آزمایشی با data set قابل تست.
- import دو بار با یک idempotency key رکورد تکراری نسازد.
- dry-run هیچ تغییری در جداول دامنه نداشته باشد.
- خطاهای row-level با sheet/row/field و پیام قابل فهم گزارش شوند.
- import بزرگ در background اجرا و قابل resume باشد.
- totals وزنی/ریالی قبل و بعد قابل مقایسه باشد.
- سازمان در هر مرحله بتواند batch را لغو کند؛ لغو batch committed با reversal plan انجام شود.
