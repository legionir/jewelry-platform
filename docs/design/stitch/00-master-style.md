# پرامپت مادر Stitch — هم‌خانواده با قالب تأییدشدهٔ «داشبورد طلافروش»

مرجع استایل (تأییدشده در Stitch، پروژهٔ `15487870864316202677`، اسکرین `ba6de7df12a2473284c554b30e445ea5`):
`docs/design/stitch/screens/retailer-web/dashboard.html`

این متن **ابتدای پرامپت هر صفحه** قرار می‌گیرد (در MCP: همان `prompt` ارسال‌شده به `generate_screen_from_text`؛
در وب Stitch: به‌عنوان بخش اول پیام + تصویر قالب). بعد از آن «PAGE BRIEF» همان صفحه می‌آید.
هدف: هر صفحه دقیقاً همان پوسته، پالت، فونت، کارت‌ها و اجزای «داشبورد طلافروش» را داشته باشد، و HTML خروجی
با `data-field` / `data-repeat` / بلوک‌های STATE بدون تغییر دستی به قالب داینامیک Angular تبدیل شود.

---

## متن پرامپت مادر (کپی کنید)

```text
You are designing ONE new screen inside an existing Stitch project. This project already contains the
APPROVED MASTER SCREEN "داشبورد طلافروش" (screen id ba6de7df12a2473284c554b30e445ea5). Copy its design
system and shell EXACTLY; only the <main> content described in the PAGE BRIEF below changes. Every
screen in this project must look like the same product and the same design system as that master.

=== 1) FILE SHELL (identical to the master on every screen) ===
- <!DOCTYPE html> <html dir="rtl" lang="fa"> with <meta charset> and viewport.
- <head>: exact same Vazirmatn font link (wght@400;500;600;700;800), Material Symbols Outlined link
  (wght,FILL@100..700,0..1), Tailwind CDN script (?plugins=forms,container-queries), the same
  <script id="tailwind-config"> (colors: primary #b58a2a, background-light #f8f7f6, background-dark
  #1f1b13; fontFamily display ["Public Sans"]; borderRadius DEFAULT 0.25rem, lg 0.5rem, xl 0.75rem,
  full 9999px) and the same <style type="text/tailwindcss"> block (body font Vazirmatn,
  .tabular-nums). No other CSS files, no other scripts, no JavaScript.
- <body class="bg-background-light text-stone-900 min-h-screen antialiased selection:bg-primary/20 selection:text-primary">
- Tailwind utility classes ONLY; no inline style="" attributes; no external images; no emoji.

=== 2) APP SHELL (copy the master markup; only the active nav item and page title change) ===
- <div class="flex min-h-screen"> with a right-side (RTL) <aside class="hidden md:flex flex-col
  justify-between w-64 shrink-0 bg-white p-4 shadow-sm">: brand header (diamond icon in w-10 h-10
  rounded-lg bg-primary/10 text-primary; name text-lg font-bold text-primary leading-tight; subtitle
  text-xs text-stone-500), <nav aria-label="منوی اصلی" class="flex flex-col gap-1.5">, bottom version
  box (px-3 py-3 rounded-xl bg-background-light; "نسخه سامانه" + ۲.۴.۰ tabular-nums).
- ACTIVE nav item: class="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-primary/10 text-primary
  font-bold transition-all duration-200 active:scale-95 relative" containing
  <span class="w-1 h-5 bg-primary rounded-full absolute right-0"></span>,
  <span class="material-symbols-outlined text-xl" data-icon="ICON">ICON</span> and
  <span class="text-sm">LABEL</span>.
- INACTIVE nav item: class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-stone-600
  hover:bg-stone-100 hover:text-stone-900 transition-all duration-200 active:scale-95" with the same
  icon span and <span class="text-sm font-medium">LABEL</span>.
- The PAGE BRIEF lists the app's sidebar items (labels + material icon names, in order). Use exactly
  those and do not add, remove or rename items. Only the page listed as ACTIVE differs.
- Main column: <div class="flex-1 flex flex-col min-w-0"> then <header class="bg-white/80
  backdrop-blur-md sticky top-0 z-20 shadow-sm"> with inner <div class="flex justify-between
  items-center w-full px-6 py-3.5">, the mobile menu button, the title block
  (<h1 class="text-xl font-bold text-stone-900 tracking-tight">PAGE TITLE</h1> +
  <p class="text-xs text-stone-500 hidden sm:block">PAGE SUBTITLE</p>), and on the other side the
  header actions: optional page action button(s) given in the PAGE BRIEF, then the master's
  «تمدید اشتراک» primary pill (bg-primary text-white, workspace_premium icon), notification bell
  (with gold dot) and account icon button — always present.
- <main class="flex-1 p-6 space-y-6 max-w-7xl w-full mx-auto"> starts with the amber trial banner
  copied from the master (دوره آزمایشی اشتراک شما رو به پایان است / تمدید اشتراک) and then ONLY the
  content blocks of the PAGE BRIEF, top to bottom.

=== 3) COMPONENT RECIPES (exact classes; never invent new styles) ===
- Surface card: class="bg-white rounded-xl p-5 shadow-sm border border-stone-100" (block title:
  <h2 class="text-base font-bold text-stone-900">; optional muted description text-xs text-stone-500).
- Table card: <section class="bg-white rounded-xl shadow-sm border border-stone-100 overflow-hidden">
  with header <div class="px-6 py-4 flex items-center justify-between border-b border-stone-100">
  (h2 + optional link class="text-xs font-medium text-primary hover:underline") and
  <div class="overflow-x-auto"><table class="w-full text-right border-collapse">; thead row
  class="bg-background-light text-stone-500 text-xs font-medium border-b border-stone-100",
  th class="px-6 py-3.5" scope="col"; tbody rows class="border-b border-stone-100 last:border-0
  hover:bg-background-light/60", td class="px-6 py-4 text-sm text-stone-700".
- Stat card: <div class="bg-white rounded-xl p-5 shadow-sm border border-stone-100 flex flex-col
  justify-between gap-4 hover:border-primary/30 transition-colors">; top row = label
  text-sm font-medium text-stone-500 + icon tile w-9 h-9 rounded-lg bg-primary/10 text-primary
  flex items-center justify-center (material icon text-xl); bottom row = value text-3xl font-bold
  text-stone-900 tabular-nums + note text-xs text-stone-400. Grid wrapper: grid grid-cols-1
  sm:grid-cols-2 lg:grid-cols-4 gap-5.
- Form field: <label for="ID" class="block text-xs font-medium text-stone-600 mb-1.5">LABEL</label> +
  input/select class="w-full rounded-lg border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900
  focus:border-primary focus:ring-primary tabular-nums"; numeric fields also inputmode="decimal".
  NEVER drop px-3 py-2.5 from an input/select: every text input, select and textarea has the same
  padding and text-sm so all controls compute to the same height (≈42px) — no field may be shorter.
  Form grid: grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end, primary submit as last cell.
- FORM SUBMIT BUTTON (must match the inputs exactly): the submit button sits in the same grid row and
  carries NO visible label; wrap it in a plain <div class="flex items-end"> (or an invisible label
  spacer) so its bottom edge aligns with the bottom of the inputs, and give the button the EXACT
  height of an input: class="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5
  rounded-lg bg-primary border border-primary text-white text-sm font-medium leading-5
  hover:bg-primary/90 transition-all duration-200 active:scale-95" with an icon
  <span class="material-symbols-outlined text-base">ICON</span>. Never use py-3, h-12, text-base,
  text-lg or a taller button inside a form: button height, font size (text-sm) and bottom alignment
  must be identical to the adjacent inputs.
- Row actions column (every table with an «عملیات» column): the actions cell ALWAYS contains a vertical
  stack <div class="flex flex-col items-start gap-1.5"> — NEVER flex-row, flex items-center, or inline
  links/buttons. In EVERY row the same action appears in the same position: the primary text link
  («جزئیات» / «مشاهده») is always the FIRST (top) item; optional small secondary button(s)
  («مرجوعی» / «دریافت کالا») come BELOW it. When a row has no optional button, simply omit that item;
  the first action stays on the first line so identical actions of all rows line up vertically under
  each other (never let a later action slide into the missing button's place). Use
  <td class="px-6 py-4 text-sm text-stone-700 align-top"> for the actions cell.
- Buttons: primary = inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary
  text-white text-xs sm:text-sm font-medium hover:bg-primary/90 transition-all duration-200
  active:scale-95; secondary = inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg
  bg-white border border-stone-200 text-stone-700 text-xs sm:text-sm font-medium hover:bg-stone-50
  transition-all duration-200; text link = text-xs font-medium text-primary hover:underline;
  small in-row action = px-2.5 py-1.5 text-xs rounded-lg (secondary or primary colors).
- Status pill: <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium
  VARIANT"> with soft variants ONLY: success bg-emerald-50 text-emerald-700; warning bg-amber-50
  text-amber-700; danger bg-red-50 text-red-700; neutral bg-stone-100 text-stone-600;
  gold bg-primary/10 text-primary.
- Alert: rounded-xl p-4 flex items-start gap-3 border text-sm (danger bg-red-50 border-red-200
  text-red-800; success bg-emerald-50 border-emerald-200 text-emerald-800; warning bg-amber-50
  border-amber-200/80 text-amber-900; info bg-sky-50 border-sky-200 text-sky-900) + material icon.
- Empty state: <div class="flex flex-col items-center justify-center max-w-sm mx-auto gap-3"> with
  icon tile w-14 h-14 rounded-xl bg-background-light text-stone-400, title text-sm font-bold
  text-stone-800, hint text-xs text-stone-500 leading-relaxed, optional primary button. Inside a
  table it is one <tr><td colspan="N" class="px-6 py-14 text-center">.
- Loading skeleton: animate-pulse bg-stone-100 rounded-lg bars placed in the same card layouts.
- Media/image placeholder: <div class="w-10 h-10 rounded-lg bg-background-light text-stone-400
  flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-xl">image</span></div>
  (never a real external image).

=== 4) DYNAMIC-READY CONTRACT (mandatory — this HTML becomes an Angular template) ===
- Every data-driven value gets data-field="<fieldName>" on the element that contains ONLY that value
  (e.g. <span data-field="amount">۱۲٬۵۰۰٬۰۰۰ ریال</span>). Use the exact field names listed in the
  PAGE BRIEF.
- Every repeated row/card gets data-repeat="<collection>" on the repeated root element
  (<tr data-repeat="sales">, <div data-repeat="kpis">). Render 3–4 realistic sample items in Persian
  with Persian digits (۱۲۳), Jalali dates (۱۴۰۵/۰۹/۰۴ ۱۰:۱۵) and Rial amounts with separators
  (۱۲٬۵۰۰٬۰۰۰ ریال).
- Status pills: text span has data-field="statusLabel", the pill element also has
  data-field-variant="statusVariant" (success | warning | danger | neutral | gold).
- Keep static labels separate from dynamic values (two sibling elements).
- At the END of <main>, after all content, add commented-out state blocks using the SAME shell and
  card classes, each wrapped in markers:
  <!-- STATE: empty --> ... <!-- /STATE -->
  <!-- STATE: loading --> ... <!-- /STATE -->
  <!-- STATE: error --> ... <!-- /STATE -->
  For submit buttons also add <!-- STATE: submitting --> with the disabled loading button variant.
  Every list/table/form page must include these blocks (error = danger alert with retry button;
  loading = skeleton; empty = empty state with hint + CTA where the brief says so).
- Use <a href="#"> for links, <button type="button"> for buttons, <label for> + id for inputs,
  aria-label on icon-only buttons, and <span class="material-symbols-outlined">ICON_NAME</span> for
  all icons. No <img>, no JavaScript, no inline styles.

=== 5) UNIFIED LOOK ACROSS PAGES ===
All pages must look like siblings of the approved "داشبورد طلافروش": same white right sidebar, same
sticky translucent top bar, same #f8f7f6 warm background, same gold #b58a2a accents, same rounded-xl
white cards with border-stone-100 and shadow-sm, same Vazirmatn typography, same p-6 / space-y-6
rhythm, same table, button, pill, form, empty-state and banner recipes. Never restyle the shell,
palette, fonts, radii or components for a single page. Do NOT add pages, menus, sections, buttons or
features that are not listed in the PAGE BRIEF.
```

---

## قالب «PAGE BRIEF» (بعد از متن بالا، برای هر صفحه)

```text
=== PAGE BRIEF: <app>/<slug> — «<عنوان فارسی>» (route <path>) ===
Sidebar (label/icon in order): ... . ACTIVE item: <label>.
Header: H1 «...»; subtitle «...»; header action(s): ... (or: none — keep only تمدید اشتراک + bell + account).
Content blocks inside <main>, top to bottom:
1) <kind> «title»: ... exact fields, labels, placeholders, sample values, columns, buttons ...
2) ...
Commented states at the end of main: empty (...), loading (...), error (...), submitting (...).
Data hooks recap: data-repeat="..."; fields: a, b, c; form fields: x, y.
```

## چک‌لیست پذیرش هر صفحه

- [ ] پوسته (سایدبار راست + نوار بالا + بنر اشتراک) دقیقاً مثل `screens/retailer-web/dashboard.html` است و فقط آیتم فعال منو عوض شده.
- [ ] هیچ رنگ/فونت/شعاع/کارت جدیدی خارج از بند ۳ نیست؛ همه‌چیز با کلاس‌های مستر ساخته شده.
- [ ] هر مقدار داینامیک `data-field` و هر تکرار `data-repeat` دارد؛ نام فیلدها با PAGE BRIEF یکی است.
- [ ] ۳ تا ۴ آیتم نمونهٔ فارسی با ارقام فارسی، تاریخ جلالی و مبلغ ریالی با جداکننده وجود دارد.
- [ ] بلوک‌های `STATE: empty / loading / error` (و در فرم‌ها `submitting`) به‌صورت کامنت در انتهای `main` هست.
- [ ] هیچ اسکریپت/جاوااسکریپت/تصویر خارجی/`style=""` اضافه‌ای ندارد؛ فقط Tailwind + دو فونت مستر.
- [ ] در ۳۹۰px ستون‌ها تک‌ستونه‌اند و جدول‌ها داخل `overflow-x-auto` هستند.
- [ ] هیچ بخش/دکمه/فیلد خارج از PAGE BRIEF اضافه نشده است.
- [ ] دکمهٔ ثبت فرم دقیقاً هم‌ارتفاع input/selectهاست (`px-4 py-2.5 text-sm border` هم‌ارتفاع `px-3 py-2.5 text-sm border`) و لبهٔ پایین آن با لبهٔ پایین ورودی‌ها تراز است؛ هیچ ورودی‌ای `px-3 py-2.5` کم ندارد.
- [ ] سلول «عملیات» همهٔ ردیف‌ها `<div class="flex flex-col items-start gap-1.5">` است (عمودی، نه افقی)؛ اکشن اول هر ردیف (لینک «جزئیات»/«مشاهده») همیشه خط اول است و اکشن‌های اختیاری زیر آن؛ ردیف بدون دکمهٔ اختیاری باعث جابه‌جایی اکشن اول نمی‌شود.

## محدودیت MCP

`generate_screen_from_text` در stitch2 فقط `prompt` می‌گیرد (فیلد تصویر ندارد)؛ پس در ارسال MCP، تصویر
اسکرین‌شات پیوست نمی‌شود و محتوای صفحه به‌صورت متنی در PAGE BRIEF توصیف می‌شود و قالب تأییدشده با
ارجاع به همان اسکرین در همین پروژه مبنا قرار می‌گیرد. در وب Stitch می‌توان همان پرامپت را همراه PNG
`docs/audit/ui-screenshots/<app>/desktop/<page>.png` (فقط مرجع محتوا، نه استایل) پیوست کرد.
