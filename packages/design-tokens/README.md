# @jip/design-tokens

توکن‌های طراحی پلتفرم صنایع‌دستی و جواهر (JIP). این پکیج **مستقل از Angular** است و فقط شامل CSS، JSON و TypeScript خالص می‌باشد.

## محتوا

| فایل | کاربرد |
| --- | --- |
| `src/tokens.css` | CSS custom properties (منبع حقیقت در زمان اجرا) |
| `src/tokens.json` | همان توکن‌ها به‌صورت JSON برای ابزارها و اسکریپت‌ها |
| `src/index.ts` | نسخه TypeScript خالص (`tokens`) برای مصرف غیر-CSS |

## دسته‌بندی توکن‌ها

- **color** — رنگ‌های semantic: `surface`, `on-surface`, `primary`, `secondary`, `success`, `warning`, `danger`, `border`, `muted` برای دو تم `light` (پیش‌فرض) و `dark` (`[data-theme="dark"]`).
- **typography** — فونت فارسی `Vazirmatn` با fallback، اندازه‌ها، `line-height` (بدنه ۱٫۸)، وزن‌های ۴۰۰/۵۰۰/۶۰۰/۷۰۰.
- **spacing** — مقیاس مبتنی بر ۴px.
- **radius**, **shadow**, **z-index**, **motion** (duration/easing), **layout** (max-width، گرید ۱۲ ستونی).

## نحوه استفاده

### CSS

```css
/* در استایل اصلی اپ (یک‌بار) */
@import "@jip/design-tokens/tokens.css";

.card {
  background: var(--color-surface);
  color: var(--color-on-surface);
  border: var(--border-width-thin) solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  font-family: var(--font-family-base);
  line-height: var(--line-height-body);
}
```

### TypeScript

```ts
import { tokens, color, space, z } from '@jip/design-tokens';

const gold = color('primary', 'dark');
const gap = space('4');   // 1rem
const layer = z('modal'); // 600
```

### تغییر تم

روی `<html>` (یا هر wrapper) مقدار `data-theme` را تنظیم کنید:

```html
<html data-theme="dark">
```

اگر `data-theme` تنظیم نشود، تم بر اساس `prefers-color-scheme` سیستم انتخاب می‌شود.

## قواعد الزامی

1. **رنگ‌های raw در کامپوننت‌ها ممنوع است.** هیچ کامپوننتی نباید مقدار hex/rgb مستقیم بنویسد.
2. فقط **توکن‌های semantic** مجازند (`var(--color-*)`, `var(--space-*)`, ...).
3. مقادیر hex فقط در `src/tokens.css` و `src/tokens.json` تعریف می‌شوند (تنها منبع حقیقت).
4. برای رنگ‌های جدید، ابتدا توکن semantic اضافه کنید، سپس در کامپوننت مصرف کنید.
5. spacing و font-size نیز فقط از طریق توکن‌ها؛ مقادیر پیکسلی مستقیم مجاز نیست.

این قواعد در گام پذیرش فاز ۲ (P2.7) به‌صورت خودکار بررسی می‌شوند.
