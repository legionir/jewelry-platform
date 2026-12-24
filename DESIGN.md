# DESIGN.md — قرارداد سیستم طراحی jewelry-platform

این سند قرارداد عملی سیستم طراحی مشترک شش اپ (`retailer`, `wholesaler`, `manufacturer`, `keifi`, `consumer`, `platform-admin`) است. مرجع بصری/محصولی کامل در [`docs/product-spec/DESIGN_SYSTEM.md`](docs/product-spec/DESIGN_SYSTEM.md) است؛ مرجع **کد** فقط فایل توکن‌هاست:

- `packages/design-tokens/src/tokens.css` — تنها محل مجاز مقادیر خام رنگ/سایه/فاصله.
- `packages/design-system-angular/src/foundations/app-theme.scss` — لایهٔ سراسری سازگار با کلاس‌های قدیمی (`.page`, `.card`, `.btn-*`, `.tbl`, ...).
- `packages/design-system-angular/` — کامپوننت‌ها و پرimitiveهای مشترک.

## ۱) توکن‌ها (نام‌گذاری معنایی)

| دسته | نمونه توکن‌ها | کاربرد |
|---|---|---|
| سطح و متن | `--color-surface`, `--color-surface-raised`, `--color-surface-sunken`, `--color-on-surface`, `--color-on-surface-muted`, `--color-border`, `--color-border-strong`, `--color-muted`, `--color-overlay`, `--color-overlay-subtle` | پس‌زمینه، کارت، متن، مرز، مودال |
| وضعیت‌ها | `--color-primary/primary-strong/primary-soft/on-primary`, `--color-secondary*`, `--color-info*`, `--color-success*`, `--color-warning*`, `--color-danger*` | برند، وضعیت سند/پرداخت/خطا/هشدار؛ هر وضعیت باید متن یا آیکون همراه داشته باشد و فقط رنگ نباشد |
| تایپوگرافی | `--font-family-fa/base/latin/mono`, `--font-size-xs..4xl`, `--line-height-*`, `--font-weight-*`, `--letter-spacing-*` | متن فارسی RTL، سلسله‌مراتب تیتر/بدنه/label |
| فاصله و چیدمان | `--space-0..24` (مقیاس ۴px), `--layout-*`, `--radius-*` | padding/gap/شعاع گوشه |
| سایه | `--shadow-none/sm/md/lg/inset` | ارتفاع کارت، دکمه، حالت فشرده |
| حرکات | `--motion-duration-*`, `--motion-easing-*` | گذارها؛ با `prefers-reduced-motion` به صفر می‌رسند |
| فوکوس | `--focus-ring-width/offset/color` | حلقهٔ `:focus-visible` |

قاعدهٔ تم: پیش‌فرض روشن روی `:root` است و تم تیره با `[data-theme="dark"]` روی `<html>` یا wrapper فعال می‌شود؛ فقط مقادیر معنایی بازنگاشت می‌شوند و کامپوننت‌ها نباید رنگ خام داشته باشند. aliasهای قدیمی `--jip-*` در `tokens.css` فقط برای سازگاری‌اند و کد جدید باید `--color-*`/`--space-*`/`--radius-*`/`--shadow-*` را مستقیم مصرف کند.

## ۲) حالت‌های الزامی اجزا

- **تعاملی:** default, hover, active/pressed, focus-visible (outline با `--focus-ring-*`), disabled (کاهش opacity + cursor)، loading (skeleton/spinner با متن وضعیت).
- **داده:** empty (پیام + اقدام بعدی)، error (پیام قابل‌فهم + تلاش مجدد)، success، warning، info.
- **فرم:** label همیشه حاضر، `aria-invalid` با مرز `--color-danger`، متن خطای متصل به فیلد، ورودی‌های عددی با ارقام tabular و واحد مشخص (ریال/گرم).
- **RTL:** استفاده از logical properties (`margin-inline`, `padding-inline`, `inset-inline`) و آزمون بصری در ۳۹۰/۷۶۸/۱۴۴۰px.
- **دسترس‌پذیری:** کنتراست WCAG 2.2 AA برای متن/کنترل‌ها و `prefers-reduced-motion` برای انیمیشن‌ها.

## ۲.۱) تایپوگرافی اجرایی

Vazirmatn (لایسنس SIL OFL 1.1 در `docs/licenses/Vazirmatn-OFL.txt`) به‌صورت self-hosted در هر شش اپ با چهار وزن واقعی بارگذاری می‌شود: 400 Regular، 500 Medium، 600 SemiBold، 700 Bold؛ همه با `font-display: swap` و Regular/SemiBold به‌صورت `rel="preload"`. ترتیب لایه‌های استایل هر اپ در `angular.json` اجباری است: `packages/design-tokens/src/tokens.css` ← `animations.scss` ← `app-theme.scss` ← `apps/<app>/src/styles.scss`. قرارداد بالا با `pnpm check:theme` (`tools/check-theme-contract.mjs`) در CI تضمین می‌شود.

## ۳) اجرای منع رنگ خام

بررسی خودکار در CI با `pnpm check:colors` (`tools/check-design-tokens.mjs`) اجرا می‌شود و هر هگز/`rgb()`/`hsl()` خارج از `packages/design-tokens` را در `.scss/.css/.html/.ts` (به‌جز فایل‌های تست و `meta name="theme-color"`) رد می‌کند. رنگ `meta theme-color` هر شش اپ باید با `--color-primary` هم‌ارز بماند. تست‌های ابزار با `pnpm test:tools` اجرا می‌شوند.
