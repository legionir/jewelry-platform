# پرامپت مادر Stitch — استایل یکپارچهٔ همهٔ صفحات (D-82)

این متن را **قبل از پرامپت هر صفحه** (یا به‌عنوان بخش اول همان پیام) به Stitch بدهید و تصویر قالب تأییدشدهٔ صفحهٔ اول را هم پیوست کنید.
هدف: همهٔ صفحات شش اپ شبیه یک خانواده باشند و خروجی HTML/CSS برای داینامیک‌سازی در Angular آماده باشد.

---

## متن پرامپت مادر (کپی کنید)

```text
You are continuing an existing web app design in Stitch. The app is a Persian (fa-IR, RTL)
jewelry business platform with six panels (consumer, retailer, wholesaler, manufacturer,
keifi/union, platform admin). I have already approved ONE screen as the master template;
see the attached approved screen image. Every new screen MUST look like it belongs to the
same design system and the same product family as that approved screen.

=== NON-NEGOTIABLE STYLE CONSISTENCY (same on every screen) ===
1. Shell & layout: keep the exact same app shell as the master template — right-side
   fixed sidebar in RTL (brand mark + grouped nav items with icons, active item has
   primary-soft background and primary text), top bar (page title/breadcrumb right,
   search field center, notifications/profile/actions left), main content area with
   max-width ~1200px, padding 24px, 16px vertical rhythm. On mobile (390px) the sidebar
   collapses to a drawer and content is a single column with no horizontal scroll.
2. Color palette (use ONLY these tokens via CSS variables):
   --color-background #FFF8F0; --color-surface #FFFFFF; --color-surface-sunken #F7F0E3;
   --color-border #E8E0D4; --color-border-strong #D9CDB8;
   --color-primary #735C00; --color-primary-strong #5C4A00; --color-primary-soft #F3E7C9;
   --color-primary-container #D4AF37; --color-gold #D4AF37;
   --color-on-surface #1F1B16; --color-on-surface-muted #6F6657;
   --color-success #2E7D32; --color-success-soft #E6F2E7;
   --color-danger #B3261E; --color-danger-soft #FBE7E5;
   --color-warning #8A5A00; --color-warning-soft #FDF0D5;
   No other colors, no dark panels, no heavy gradients (only the 3px gold gradient bar
   on top of KPI stat cards).
3. Typography: Vazirmatn, RTL; H1 32px/600 (24px on mobile), H2 20px/600, H3 16px/600,
   body 14px/400, muted meta 12px/400. Line-height 1.6 for body, 1.3 for headings.
4. Shape & spacing: 8px spacing grid; cards radius 16px, 1px border, 24px padding,
   subtle shadow; inputs 44px height, radius 12px; buttons 44px height, radius 12px;
   badges and chips fully rounded pills.
5. Components (identical on every screen):
   - Page header: small muted breadcrumb above, H1 + muted subtitle, primary/secondary/
     ghost action buttons aligned to the end side of the header.
   - Card: surface background, border, radius 16, title 16px semibold, optional muted
     description, 16px gap between blocks.
   - Form row: fields laid out directly inside the card on a responsive grid
     (minmax 180px), no nested sunken boxes or dashed frames; primary button aligned to
     the start side on desktop, full-width on mobile.
   - Table: sunken header row with 12px muted labels, 48px rows, hairline separators,
     hover surface-sunken, last column for actions (text link "مشاهده" or small buttons).
   - Stat card: surface + border + radius 16, 3px gold gradient bar on top, 12px muted
     label, 24px semibold value, optional muted delta.
   - Badge: soft pill (success/danger/warning/primary-soft) with matching text color.
   - Alerts: soft background + border, icon + message, dismissible.
   - Empty state: centered surface card, soft icon circle, title, muted hint, optional CTA.
   - Loading state: 3 skeleton rows/cards with subtle pulse.
6. Language & direction: everything RTL (dir="rtl" lang="fa"), all copy in Persian,
   Jalali dates (e.g. ۱۴۰۵/۰۹/۰۴), Rial amounts with separators (e.g. ۸۵۰٬۰۰۰ ریال).
   Keep the same labels that already exist in the app (see the page brief).
7. Unified look across pages: do NOT invent a new style for any page. Only the content
   area differs; shell, palette, typography, radii, shadows, spacing, buttons, badges,
   tables, forms and states stay exactly the same as the master template.

=== OUTPUT CONTRACT (so the HTML is easy to convert to dynamic Angular templates) ===
- Return ONE self-contained HTML file: semantic HTML5 (header, nav, main, section,
  article, table), one <style> block at the top using ONLY CSS variables from item 2,
  no inline style attributes, no JavaScript, no external fonts/images/scripts, no
  frameworks, no unsplash URLs.
- Use consistent BEM-style class names (e.g. page-header, card, card__title, data-table,
  data-table__row, form-row, field, btn btn--primary, badge badge--success, kpi-grid,
  kpi-card). Reuse the same class names the master template uses.
- Dynamic data: mark every value that comes from the API with data-field="<name>"
  (e.g. data-field="title", data-field="sku", data-field="statusLabel", data-field="amount")
  and every repeated block with data-repeat="<collection>"
  (e.g. data-repeat="items" on each product card, data-repeat="orders" on each table row).
  Use realistic sample data, one item repeated at least 3 times so the loop is obvious.
- Keep dynamic text isolated: text node inside its own element, no text concatenated
  into decorative markup; icons as inline SVG or CSS, not images.
- For images use <img data-field="imageUrl" alt=""> with a neutral surface-sunken
  placeholder background and aspect-ratio frame (never a real external URL).
- Include all states as clearly separated commented blocks at the end of main:
  <!-- STATE: loading -->, <!-- STATE: empty -->, <!-- STATE: error --> (hidden by
  default or commented; same shell, only the content card changes). Every list/table
  page needs all three; every form page needs loading/error on the submit button and an
  error alert variant.
- Keep interactive elements keyboard-accessible (real <button>, <a>, <input>, <select>,
  <table> with <thead>/<tbody>), labels linked to inputs, aria-label on icon buttons.
- Do not add pages, routes, menus or features that are not listed in the page brief.
```

---

## چک‌لیست کنترل کیفیت قبل از پذیرش قالب هر صفحه

- [ ] پوسته (سایدبار/نوار بالا) دقیقاً مثل قالب تأییدشده است.
- [ ] فقط از متغیرهای رنگ بند ۲ استفاده شده؛ هیچ رنگ خام دیگری نیست.
- [ ] `H1` صفحه ۳۲px (دسکتاپ) / ۲۴px (موبایل) است و در هر صفحه فقط یک `H1` هست.
- [ ] جدول/کارت/فرم از الگوهای بند ۵ است و کلاس‌ها با قالب مادر یکی است.
- [ ] هر مقدار داینامیک `data-field` دارد و هر تکرار `data-repeat`.
- [ ] حالت‌های loading/empty/error وجود دارد (حتی به‌صورت کامنت بلوک).
- [ ] تصویر خارجی/فونت خارجی/جاوااسکریپت ندارد؛ خروجی یک فایل HTML با یک `<style>` است.
- [ ] در موبایل ۳۹۰px ستون‌ها زیر هم و بدون اسکرول افقی‌اند.
- [ ] هیچ متن یا دکمه یا فیلدی خارج از «محتوای صفحه» اضافه نشده است.
