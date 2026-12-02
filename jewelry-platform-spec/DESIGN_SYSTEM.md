# Design System — Global UI/UX Standard

## 1. هدف و اصول طراحی

یک زبان بصری مشترک، مدرن، حرفه‌ای، منعطف و premium برای شش اپلیکیشن مستقل بساز. ظاهر باید برای کار روزانه حسابداری/تولید قابل استفاده باشد؛ نه صرفاً صفحه بازاریابی زیبا.

اصول:
- Clarity first: اولویت با خوانایی اعداد، وزن، مبلغ، وضعیت و عملیات.
- Calm premium: زمینه‌های خنثی و روشن، تایپوگرافی دقیق، accent طلایی کنترل‌شده.
- Consistency: یک رفتار یکسان برای Button، Table، Form، Dialog و Status در همه اپ‌ها.
- Density choice: حالت Comfortable و Compact برای کاربران حرفه‌ای.
- Responsive: desktop-first برای ERP، ولی تمام عملیات اصلی روی tablet/mobile قابل استفاده باشد.
- Accessibility: هدف WCAG 2.2 AA.
- RTL-native: layout از ابتدا راست‌چین طراحی شود؛ نه تبدیل چپ‌چین با overrideهای پراکنده.
- Data confidence: وضعیت سند، تاریخ، واحد و قطعیت قیمت همیشه واضح باشد.

## 2. ساختار Design System

`packages/design-tokens` شامل tokens خام و semantic است.
`packages/design-system-angular` شامل کامپوننت‌ها، directives و services عمومی است.
هر اپ فقط theme/persona metadata و navigation خودش را دارد.

لایه‌ها:
1. Foundations: color, typography, spacing, radius, elevation, motion, breakpoints.
2. Primitives: Button, IconButton, Text, Divider, Surface, Stack, Grid.
3. Inputs: TextField, NumberField, MoneyField, WeightField, Search, Select, Combobox, DatePicker, Checkbox, Radio, Switch, Textarea, FileUpload.
4. Navigation: AppShell, Sidebar, Topbar, Breadcrumb, Tabs, Menu, Pagination.
5. Data display: Table, DataGrid, Stat, Badge, Avatar, Timeline, DescriptionList, Tooltip.
6. Feedback: Toast, InlineAlert, EmptyState, Skeleton, Progress, ErrorState, ConfirmDialog.
7. Workflow: Stepper, ApprovalTimeline, StatusHistory, DocumentPreview, CommandPalette.
8. Domain visual components: MoneyDisplay, WeightDisplay, PurityDisplay, PriceBreakdown, DocumentStatus, PartyIdentity. این‌ها فقط نمایش عمومی هستند و منطق محاسبات دامنه داخلشان قرار نمی‌گیرد.

## 3. رنگ‌ها و تم‌ها

از CSS custom properties و semantic tokens استفاده کن. نام رنگ خام در component ممنوع است.

### Light theme

```css
:root {
  --color-brand-50: #fbf7eb;
  --color-brand-100: #f3e8c8;
  --color-brand-500: #b58a2a;
  --color-brand-600: #96701f;
  --color-neutral-0: #ffffff;
  --color-neutral-50: #f8f8f7;
  --color-neutral-100: #f0f0ee;
  --color-neutral-200: #e2e2de;
  --color-neutral-500: #777a78;
  --color-neutral-700: #3e4240;
  --color-neutral-900: #171a19;
  --color-success-600: #16794a;
  --color-warning-600: #a96812;
  --color-danger-600: #bd3434;
  --color-info-600: #2563a6;
  --surface-canvas: var(--color-neutral-50);
  --surface-panel: var(--color-neutral-0);
  --surface-subtle: var(--color-neutral-100);
  --text-primary: var(--color-neutral-900);
  --text-secondary: var(--color-neutral-500);
  --border-default: var(--color-neutral-200);
  --focus-ring: #2563a6;
}
```

### Dark theme

Dark theme باید بر اساس surfaceهای خنثی و کم‌کنتراست طراحی شود؛ طلایی فقط accent است و نباید متن اصلی یا سطح بزرگ را بپوشاند. توکن‌های semantic بالا را در `[data-theme="dark"]` override کن. برای متن primary حداقل contrast 4.5:1 و برای اجزای UI/مرزهای ضروری حداقل 3:1 را تست کن.

### وضعیت‌ها

- Success فقط برای انجام موفق/تأییدشده.
- Warning برای نیازمند توجه/نزدیک سررسید.
- Danger برای خطا/رد/ریسک واقعی.
- Info برای اطلاعات خنثی.
- Draft/Neutral از خاکستری استفاده کند.
- رنگ status تنها راه انتقال معنا نباشد؛ متن و icon نیز لازم است.

## 4. تایپوگرافی و اعداد

- فونت اصلی فارسی: Vazirmatn با self-hosting و license file معتبر.
- fallback: system sans-serif مناسب فارسی.
- تیترها با وزن 600/700؛ متن بدنه 400؛ label 500.
- اندازه پایه 14px یا 15px برای محیط پرتراکم، line-height متن فارسی 1.7 تا 1.9.
- hierarchy: Display، H1، H2، H3، Body، Body Small، Caption، Label، Numeric.
- اعداد مالی/وزنی از tabular numerals استفاده کنند.
- در UI فارسی ارقام با locale `fa-IR` نمایش داده شوند؛ شناسه‌ها، شماره سند، SKU و کدهای قابل کپی باید نسخه ASCII قابل کپی هم داشته باشند.
- MoneyDisplay، WeightDisplay و DateDisplay formatting مرکزی داشته باشند؛ هر صفحه نباید خودش `toLocaleString` را پیاده کند.
- نمایش پول: واحد ریال/تومان کنار مقدار یا در عنوان ستون آشکار باشد؛ هیچ مقدار مبهم مثل «۵۰۰» بدون واحد نمایش داده نشود.
- وزن: واحد گرم و دقت نمایش مشخص باشد؛ در جدول می‌توان مقدار فشرده داشت، در tooltip مقدار دقیق.

## 5. RTL و چیدمان

- `dir="rtl"` روی root هر اپ.
- از CSS logical properties مانند `margin-inline-start`, `padding-inline-end`, `inset-inline-start` استفاده کن؛ `left/right` فقط برای موارد واقعاً فیزیکی.
- آیکون‌هایی که جهت حرکت دارند باید RTL-aware باشند.
- شماره تلفن، شناسه، URL، کد کالا و ورودی‌های لاتین با `dir="ltr"` کنترل‌شده نمایش داده شوند.
- متن مختلط با `<bdi>` یا wrapper direction مناسب render شود.
- جدول‌ها، breadcrumb، menu، drawer و dialog در RTL آزمون بصری داشته باشند.
- grid پایه 12 ستون، spacing scale بر مبنای 4px؛ containerها max-width منعطف داشته باشند.

## 6. App Shell استاندارد

Desktop:
- Sidebar راست، قابل collapse، دارای گروه‌بندی منو و وضعیت active.
- Topbar: انتخاب سازمان/شعبه، جست‌وجوی سراسری، اعلان‌ها، راهنمایی و حساب کاربری.
- Breadcrumb و عنوان صفحه.
- Action bar در محل ثابت بالای محتوای اصلی.
- Content canvas با سطح پس‌زمینه خنثی و cardهای محدود.

Mobile:
- Navigation drawer یا bottom navigation متناسب با نقش.
- Actionهای پرتکرار در دسترس شست باشند.
- جدول‌های گسترده به card/list یا horizontal scroll کنترل‌شده تبدیل شوند.
- formهای طولانی به section/step تقسیم شوند.

## 7. قواعد طراحی Dashboard

- تعداد KPI محدود و اولویت‌بندی شده؛ کارت‌های KPI باید عنوان، مقدار، واحد، بازه و trend context داشته باشند.
- نمودار رنگ تزئینی و بدون واحد ممنوع.
- هر نمودار باید legend، محور، empty state و متن جایگزین داشته باشد.
- Dashboard هر صنف مستقل و مبتنی بر taskهای همان صنف باشد.
- KPI قابل کلیک به فیلتر/لیست منبع برسد.

## 8. قواعد فرم‌ها

- Label همیشه بیرون از input یا از نظر بصری واضح باشد؛ placeholder جای label نیست.
- Required/Optional صریح.
- Validation نزدیک field و با متن فارسی قابل اقدام.
- Error summary برای فرم‌های طولانی.
- Save state، unsaved changes warning و server error نمایش داده شوند.
- برای فرم سند مالی/وزنی از sectionهای قابل collapse استفاده کن، اما مؤلفه‌های حیاتی و جمع نهایی همیشه دیده شوند.
- فرم چندمرحله‌ای باید progress، امکان بازگشت و حفظ داده داشته باشد.
- autosave فقط برای Draftهای غیرمالی یا با conflict handling؛ سند posted را autosave-edit نکن.

## 9. Data Grid و Table

قابلیت‌ها:
- sort، filter، search، pagination/cursor، column visibility، resize و saved view.
- sticky header در صفحات بلند.
- bulk actions با confirmation و authorization.
- row actionها در menu؛ عملیات خطرناک جدا از عملیات عادی.
- selection باید در pagination حفظ یا صریحاً reset شود.
- empty state راه‌حل‌محور؛ loading skeleton؛ error state با retry.
- ستون‌های مبلغ و وزن align عددی و tabular باشند.
- در موبایل، اولویت ستون‌ها و جزئیات expandable مشخص باشد.
- export فقط با scope/permission و audit.

## 10. کامپوننت‌های اجباری و API ظاهری

- `Button`: primary, secondary, outline, ghost, danger؛ size sm/md/lg؛ loading/disabled.
- `IconButton`: tooltip و accessible label الزامی.
- `TextField`, `MoneyField`, `WeightField`, `QuantityField`: input mask فقط برای نمایش؛ مقدار parse شده دقیق باشد.
- `Combobox`: search، keyboard navigation، empty state.
- `DatePicker`: Jalali UI، ذخیره ISO/Gregorian؛ انتخاب بازه.
- `Dialog`: focus trap، Escape، بازگشت focus به trigger.
- `Drawer`: سمت مناسب RTL، scroll داخلی.
- `Toast`: برای نتیجه کوتاه؛ خطای مهم فقط toast نباشد.
- `Badge`: برای status، نه تزئین.
- `Table`: data grid accessible.
- `StatusTimeline`: تاریخچه تغییر وضعیت.
- `MoneyDisplay`, `WeightDisplay`, `PurityDisplay`: format مرکزی.
- `PriceBreakdown`: اجزای ارزش فلز، سنگ، اجرت، سود، حق‌العمل، مالیات، تخفیف و نهایی را با عنوان مستقل نشان دهد.
- `OrganizationSwitcher`: فقط سازمان‌های مجاز کاربر.
- `PermissionGate`: برای UX؛ امنیت واقعی سمت API کنترل می‌شود.

## 11. Motion و Micro-interaction

- Motion کوتاه و هدفمند، ترجیحاً 120–200ms.
- برای `prefers-reduced-motion` انیمیشن را حذف/کاهش بده.
- skeleton و progress فقط در انتظار واقعی.
- hover برای حالت کمکی؛ اطلاعات حیاتی فقط با hover قابل دسترسی نباشد.
- drag-and-drop جایگزین keyboard interaction نداشته باشد.

## 12. Accessibility و کیفیت بصری

- هدف WCAG 2.2 AA.
- تمام فرم‌ها label و description معتبر داشته باشند.
- keyboard-only journey برای تمام فرم‌ها، table actionها و modalها.
- focus visible و ترتیب focus منطقی RTL.
- screen reader announcement برای خطا، toast و تغییر وضعیت.
- contrast خودکار برای tokenهای light/dark.
- touch target مناسب در موبایل.
- تست automated axe و تست دستی keyboard/screen reader روی flowهای اصلی.

## 13. Design Tokens و Theme API

Tokenهای زیر را اجباری کن:
- `color.*`: brand, neutral, semantic, surface, text, border, focus.
- `font.*`: family, size, weight, line-height, tracking.
- `space.*`: 0, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24.
- `radius.*`: xs, sm, md, lg, xl, pill.
- `shadow.*`: sm, md, lg, overlay.
- `z.*`: base, sticky, dropdown, overlay, toast.
- `motion.*`: fast, normal, slow, easing.
- `layout.*`: sidebar width, topbar height, content max width.

Theme از تنظیمات user (light/dark/system) و organization density پشتیبانی کند. Accent رنگ persona فقط در نشان/نوار ظریف مجاز است؛ همه اپ‌ها باید هویت برند مشترک خود را حفظ کنند.

## 14. تحویل طراحی

- Storybook یا component showcase برای همه کامپوننت‌ها.
- صفحه نمونه light/dark و RTL.
- state gallery شامل default/hover/focus/disabled/loading/error/empty.
- صفحات نمونه: Dashboard، List/Data Grid، Create/Edit Form، Document Detail، Approval/Timeline، Product Catalog و Mobile view.
- هر کامپوننت دارای API، usage note، accessibility note و test باشد.
- تغییر token مرکزی باید در تمام اپ‌ها بدون override محلی غیرضروری اعمال شود.
