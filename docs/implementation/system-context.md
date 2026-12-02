# System Context — JIP

## 1. بازیگران

| بازیگر | نقش |
|---|---|
| manufacturer | تولیدکننده مصنوعات طلا و جواهر |
| wholesaler | بنکدار/پخش عمده |
| keifi | فعال صنفی با گردش خرید/فروش وزنی |
| retailer | طلافروش/ویترین‌دار |
| consumer | مصرف‌کننده عمومی (بدون Organization الزامی) |
| platform_operator | اپراتور داخلی پلتفرم با دسترسی محدود و auditشده |

## 2. اپ‌های مستقل (شش اپ Angular)

- `manufacturer-web` — `/api/v1/manufacturer/*`
- `wholesaler-web` — `/api/v1/wholesaler/*`
- `keifi-web` — `/api/v1/keifi/*`
- `retailer-web` — `/api/v1/retailer/*`
- `consumer-web` — `/api/v1/consumer/*`
- `platform-admin-web` — `/api/v1/platform/*`
- مسیر مشترک: `/api/v1/common/*`

هر اپ shell، routing، navigation، dashboard و سطح دسترسی مستقل دارد؛ فقط Design System و API client مشترک است.

## 3. Bounded Contextها (Modular Monolith + DDD)

identity، organizations، authorization، subscriptions، network، catalog، pricing، procurement، sales، manufacturing، inventory، gold_ledger، financial_accounting، crm، documents، notifications، imports، compliance، reporting، consumer_discovery، platform_admin.

هر Context مالک مدل دامنه، جداول، migration و رویدادهای خود است. لایه‌ها: `domain`, `application`, `infrastructure`, `presentation`.

## 4. مرزهای سیستم

- **داخل مرز:** مدیریت هویت/سازمان/اشتراک، کاتالوگ، تولید، انبار، دفتر وزنی، حسابداری دوطرفه، شبکه B2B، کشف عمومی، مهاجرت داده، گزارش.
- **خارج مرز (نسخه اول):** نگهداری پول/طلای مشتری، کیف‌پول واسط، escrow، تسویه بین اعضا، دریافت کمیسیون معامله، خرید/فروش مستقیم طلا توسط پلتفرم، صدور گواهی اصالت رسمی، فروش بین‌المللی، اپ Native موبایل.

## 5. وابستگی‌های بیرونی (همه پشت Adapter)

SMS Provider، Payment Gateway (فقط اشتراک)، Tax/Compliance Adapter، Rate Feed، Calendar/Holiday Provider، Object Storage (S3/MinIO).

بدون credential واقعی، فقط Fake Provider و contract test؛ هیچ شبیه‌سازی موفقِ سرویس واقعی مجاز نیست.
