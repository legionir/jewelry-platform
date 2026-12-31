// Generates code-based seven-section reference pages using the DS tokens.
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'docs/design/reference');
await mkdir(outDir, { recursive: true });
await copyFile(path.join(root, 'packages/design-tokens/src/tokens.css'), path.join(outDir, 'tokens.css'));

const css = `/* Reference pages — semantic tokens only (no raw colors/spacing). */
* { box-sizing: border-box; }
body { margin: 0; background: var(--color-surface-sunken); color: var(--color-on-surface); font-family: var(--font-family-base); font-size: var(--font-size-md); line-height: var(--line-height-body); }
a { color: inherit; text-decoration: none; }
.shell { max-width: 1320px; margin-inline: auto; padding: var(--space-4); display: grid; gap: var(--space-5); }
.topbar { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; justify-content: space-between; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-3) var(--space-4); }
.brand { display: flex; gap: var(--space-2); align-items: center; font-weight: var(--font-weight-bold); }
.brand-mark { inline-size: 2rem; block-size: 2rem; display: grid; place-items: center; border-radius: var(--radius-md); background: var(--color-primary); color: var(--color-on-primary); }
.nav { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.nav a { padding: var(--space-1) var(--space-3); border-radius: var(--radius-pill); color: var(--color-on-surface-muted); font-size: var(--font-size-sm); }
.nav a:hover { background: var(--color-primary-soft); color: var(--color-primary-strong); }
.nav a[aria-current="page"] { background: var(--color-primary-soft); color: var(--color-primary-strong); font-weight: var(--font-weight-bold); }
.page-header { display: grid; gap: var(--space-1); }
.page-header h1 { margin: 0; font-size: var(--font-size-2xl); line-height: var(--line-height-heading-md); }
.page-header p { margin: 0; color: var(--color-on-surface-muted); max-width: 72ch; }
.grid-kpi { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4); display: grid; gap: var(--space-3); box-shadow: var(--shadow-sm); }
.card h2 { margin: 0; font-size: var(--font-size-lg); }
.muted { color: var(--color-on-surface-muted); font-size: var(--font-size-sm); }
.mono { font-family: var(--font-family-mono); font-variant-numeric: tabular-nums; }
.stat { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4); display: grid; gap: var(--space-1); }
.stat-label { color: var(--color-on-surface-muted); font-size: var(--font-size-sm); }
.stat-value { font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); font-family: var(--font-family-mono); }
.stat-hint { color: var(--color-on-surface-muted); font-size: var(--font-size-xs); }
.badge { display: inline-flex; align-items: center; gap: var(--space-1); padding: 2px var(--space-2); border-radius: var(--radius-pill); font-size: var(--font-size-xs); font-weight: var(--font-weight-medium); }
.badge-success { background: var(--color-success-soft); color: var(--color-success); }
.badge-warning { background: var(--color-warning-soft); color: var(--color-warning); }
.badge-danger { background: var(--color-danger-soft); color: var(--color-danger); }
.badge-info { background: var(--color-info-soft); color: var(--color-info); }
.table-wrap { overflow-x: auto; }
table { inline-size: 100%; border-collapse: collapse; font-size: var(--font-size-sm); }
th, td { padding: var(--space-2) var(--space-3); text-align: start; border-block-end: 1px solid var(--color-border); white-space: nowrap; }
th { color: var(--color-on-surface-muted); font-weight: var(--font-weight-medium); }
.pager { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; justify-content: space-between; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-1); padding: var(--space-2) var(--space-4); border-radius: var(--radius-md); border: 1px solid transparent; font: inherit; font-weight: var(--font-weight-medium); cursor: pointer; }
.btn-primary { background: var(--color-primary); color: var(--color-on-primary); }
.btn-secondary { background: var(--color-surface); color: var(--color-on-surface); border-color: var(--color-border-strong); }
.btn-ghost { background: transparent; color: var(--color-primary-strong); }
.btn[disabled] { opacity: 0.5; cursor: not-allowed; }
.form-row { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: end; }
.field { display: grid; gap: var(--space-1); font-size: var(--font-size-sm); min-inline-size: 180px; }
.field input, .field select { padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-on-surface); font: inherit; }
.alert { display: flex; gap: var(--space-2); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); border: 1px solid; font-size: var(--font-size-sm); }
.alert-success { background: var(--color-success-soft); border-color: var(--color-success); color: var(--color-success); }
.alert-warning { background: var(--color-warning-soft); border-color: var(--color-warning); color: var(--color-warning); }
.alert-danger { background: var(--color-danger-soft); border-color: var(--color-danger); color: var(--color-danger); }
.alert-info { background: var(--color-info-soft); border-color: var(--color-info); color: var(--color-info); }
.state { display: grid; place-items: center; gap: var(--space-2); padding: var(--space-6) var(--space-4); border: 1px dashed var(--color-border-strong); border-radius: var(--radius-lg); text-align: center; color: var(--color-on-surface-muted); }
.spinner { inline-size: 1.5rem; block-size: 1.5rem; border-radius: 50%; border: 3px solid var(--color-border); border-top-color: var(--color-primary); animation: spin 0.9s linear infinite; }
.skeleton { block-size: 0.9rem; border-radius: var(--radius-sm); background: linear-gradient(90deg, var(--color-surface-sunken), var(--color-border), var(--color-surface-sunken)); background-size: 200% 100%; animation: shimmer 1.4s ease-in-out infinite; }
.skeleton.w60 { inline-size: 60%; } .skeleton.w80 { inline-size: 80%; }
.states-grid { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
.footnote { color: var(--color-on-surface-muted); font-size: var(--font-size-xs); }
:focus-visible { outline: 2px solid var(--focus-ring-color, var(--color-primary)); outline-offset: 2px; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .spinner, .skeleton { animation: none; } }
`;
await writeFile(path.join(outDir, 'reference.css'), css);

const sections = [
  { id: 'core', file: 'core.html', name: 'هسته و سازمان', title: 'داشبورد سازمان', desc: 'نمای کلی فروش، اسناد مالی و موجودی سازمان در هفتهٔ جاری.', kpis: [['فروش امروز (ریال)', '۱۲۴٬۵۰۰٬۰۰۰', '۸ فاکتور نهایی'], ['اسناد در انتظار ثبت', '۳', 'دفتر روزنامه'], ['موجودی طلا (گرم)', '۱٬۲۴۰٫۵۰۰', '۱۴ لات فعال'], ['کاربران فعال', '۷ از ۱۰', 'ظرفیت پلن']], cols: ['شماره', 'نوع', 'طرف حساب', 'مبلغ (ریال)', 'وضعیت'], rows: [['INV-۱۰۴۲', 'فاکتور فروش', 'گالری نگین', '۴۸٬۲۰۰٬۰۰۰', ['success', 'ثبت شد']], ['REC-۲۰۹', 'رسید بانکی', 'فروشگاه یاقوت', '۱۲٬۰۰۰٬۰۰۰', ['info', 'در انتظار مغایرت‌گیری']], ['JRN-۵۱۷', 'سند دستی', 'انبار مرکزی', '۹٬۸۴۰٬۰۰۰', ['warning', 'پیش‌نویس']], ['INV-۱۰۴۱', 'فاکتور فروش', 'زرگری پارس', '۲۳٬۳۰۰٬۰۰۰', ['danger', 'معوق']]] },
  { id: 'manufacturer', file: 'manufacturer.html', name: 'تولیدکننده', title: 'داشبورد تولیدکننده', desc: 'دستورهای تولید، کارگاه‌ها، استادکاران و بهای تمام‌شدهٔ کار در جریان.', kpis: [['دستور تولید باز', '۱۴', '۳ مورد عقب‌افتاده'], ['کار در جریان (گرم)', '۸۶٫۲۵۰', 'عیار ۱۸'], ['بهای تمام‌شدهٔ ماه (ریال)', '۲٬۴۱۰٬۰۰۰٬۰۰۰', '۷٪ کمتر از برآورد'], ['ضایعات (گرم)', '۰٫۴۲۰', 'هدف: زیر ۰٫۵']], cols: ['دستور', 'محصول', 'کارگاه', 'پیشرفت', 'وضعیت'], rows: [['PO-۳۱۸', 'انگشتر نگین‌دار', 'کارگاه الف', '۸۰٪', ['info', 'در حال تولید']], ['PO-۳۱۵', 'زنجیر ظریف', 'کارگاه ب', '۱۰۰٪', ['success', 'تکمیل‌شده']], ['PO-۳۱۲', 'گوشواره حلقه‌ای', 'کارگاه الف', '۴۵٪', ['warning', 'منتظر تأیید عیار']], ['PO-۳۰۹', 'دستبند چرم', 'کارگاه ج', '۰٪', ['danger', 'متوقف']]] },
  { id: 'retailer', file: 'retailer.html', name: 'طلافروش', title: 'داشبورد طلافروش', desc: 'فروش روز، موجودی خرده‌فروشی، خرید طلا و تعمیرات.', kpis: [['فروش امروز (ریال)', '۳۸٬۹۰۰٬۰۰۰', '۵ فاکتور'], ['موجودی کالا (قلم)', '۲۱۴', '۶ مورد کم‌موجود'], ['مصرف فلز (گرم)', '۱۲٫۳۰۰', 'عیار میانگین ۱۸'], ['تعمیرات باز', '۴', '۱ مورد آمادهٔ تحویل']], cols: ['کد', 'کالا', 'وزن (گرم)', 'قیمت (ریال)', 'موجودی'], rows: [['R-۱۰۱', 'انگشتر نگین‌دار', '۵٫۲۴۰', '۴۸٬۲۰۰٬۰۰۰', ['success', '۳ عدد']], ['N-۲۰۸', 'زنجیر ظریف', '۳٫۱۱۰', '۲۱٬۵۰۰٬۰۰۰', ['warning', '۱ عدد']], ['E-۰۵۲', 'گوشواره حلقه‌ای', '۲٫۸۰۰', '۱۸٬۹۰۰٬۰۰۰', ['success', '۷ عدد']], ['B-۰۱۴', 'دستبند طلا', '۶٫۷۵۰', '۶۴٬۰۰۰٬۰۰۰', ['danger', 'ناموجود']]] },
  { id: 'wholesaler', file: 'wholesaler.html', name: 'عمده‌فروش', title: 'داشبورد عمده‌فروش', desc: 'درخواست‌های خرید، پیش‌فاکتورها، سفارش‌های خرید و ارسال‌ها.', kpis: [['RFQ باز', '۹', '۲ مورد فوری'], ['پیش‌فاکتور معتبر', '۶', '۲۸٬۴۰۰٬۰۰۰٬۰۰۰ ریال'], ['سفارش خرید در راه', '۵', 'آخرین ارسال: امروز'], ['مانده حساب طرف‌ها (ریال)', '۹٬۳۰۰٬۰۰۰٬۰۰۰', '۱ مورد سرسید گذشته']], cols: ['RFQ', 'طرف حساب', 'اقلام', 'مبلغ (ریال)', 'وضعیت'], rows: [['RFQ-۷۰۱', 'طلافروشی نگین', '۳', '۳٬۲۰۰٬۰۰۰٬۰۰۰', ['info', 'در انتظار پیش‌فاکتور']], ['QT-۴۱۲', 'گالری یاقوت', '۲', '۲٬۸۰۰٬۰۰۰٬۰۰۰', ['warning', 'ارسال‌شده']], ['PO-۲۲۰', 'زرگری پارس', '۵', '۷٬۱۰۰٬۰۰۰٬۰۰۰', ['success', 'تأییدشده']], ['SO-۱۱۸', 'طلافروشی مهر', '۱', '۹۰۰٬۰۰۰٬۰۰۰', ['danger', 'لغو‌شده']]] },
  { id: 'keifi', file: 'keifi.html', name: 'کیفی و صنف', title: 'داشبورد کیفی', desc: 'تراکنش‌های فروش، قالب‌های معامله و تعمیرات.', kpis: [['فروش امروز (ریال)', '۵۲٬۸۰۰٬۰۰۰', '۱۲ تراکنش'], ['تعمیرات پذیرش‌شده', '۷', '۲ مورد آمادهٔ تحویل'], ['خلاف قالب', '۲', 'نیازمند بازبینی'], ['موجودی صندوق (ریال)', '۸٬۴۰۰٬۰۰۰', 'تراز با دفتر']], cols: ['کد تراکنش', 'فروشنده', 'مبلغ (ریال)', 'روش', 'وضعیت'], rows: [['POS-۹۸۱۲', 'زرگری پارس', '۱۲٬۴۰۰٬۰۰۰', 'کارت', ['success', 'ثبت شد']], ['POS-۹۸۱۱', 'طلافروشی مهر', '۷٬۸۰۰٬۰۰۰', 'نقد', ['success', 'ثبت شد']], ['REP-۴۰۹', 'انگشتر مشتری', '۱٬۲۰۰٬۰۰۰', 'کارت', ['warning', 'در انتظار قطعه']], ['POS-۹۸۰۹', 'گالری نگین', '۳٬۹۰۰٬۰۰۰', 'کارت', ['danger', 'ناموفق']]] },
  { id: 'consumer', file: 'consumer.html', name: 'مصرف‌کننده', title: 'داشبورد مصرف‌کننده', desc: 'فروشندگان تأییدشده، علاقه‌مندی‌ها و استعلام‌های ثبت‌شده.', kpis: [['فروشندگان تأییدشده', '۱۲۸', '۶ شهر'], ['علاقه‌مندی‌ها', '۷', '۲ مورد کاهش قیمت'], ['استعلام‌های باز', '۲', 'پاسخ تا ۲۴ ساعت'], ['میانگین امتیاز', '۴٫۶ از ۵', 'بر پایه ۳۱ نظر']], cols: ['فروشنده', 'شهر', 'خدمت', 'امتیاز', 'وضعیت'], rows: [['گالری نگین', 'تبریز', 'فروش و تعمیر', '۴٫۸', ['success', 'تأییدشده']], ['زرگری پارس', 'تهران', 'فروش', '۴٫۵', ['success', 'تأییدشده']], ['طلافروشی مهر', 'اصفهان', 'تعمیر', '۴٫۱', ['info', 'در انتظار تأیید']], ['فروشگاه یاقوت', 'شیراز', 'فروش', '۳٫۹', ['warning', 'محدودشده']]] },
  { id: 'admin', file: 'admin.html', name: 'ادمین پلتفرم', title: 'داشبورد درآمد پلتفرم', desc: 'MRR، اشتراک‌های فعال، مستاجران و وضعیت صورت‌حساب‌ها.', kpis: [['MRR (ریال)', '۴۸۰٬۰۰۰٬۰۰۰', '۱۲٪ رشد ماهانه'], ['اشتراک فعال', '۳۴', '۶ در مهلت grace'], ['پرداخت معوق', '۳', '۹٬۲۰۰٬۰۰۰ ریال'], ['مستاجران فعال', '۴۱', '۲ در انتظار همگام‌سازی']], cols: ['سازمان', 'پلن', 'مبلغ (ریال)', 'سررسید', 'وضعیت'], rows: [['گالری نگین', 'حرفه‌ای', '۴٬۹۰۰٬۰۰۰', '۱۴۰۵/۱۰/۲۵', ['success', 'فعال']], ['زرگری پارس', 'استارتر', '۲٬۴۰۰٬۰۰۰', '۱۴۰۵/۱۰/۲۸', ['info', 'آزمایشی']], ['طلافروشی مهر', 'حرفه‌ای', '۴٬۹۰۰٬۰۰۰', '۱۴۰۵/۱۰/۲۰', ['warning', 'در مهلت']], ['جواهری سپهر', 'سازمانی', '۹٬۸۰۰٬۰۰۰', '۱۴۰۵/۱۰/۱۶', ['danger', 'معلق']]] },
];

const tint = { info: 'alert-info', warning: 'alert-warning', danger: 'alert-danger', success: 'alert-success' };

function nav(activeId) {
  return `<nav class="nav" aria-label="بخش‌ها">${sections.map((s) => `<a href="${s.file}"${s.id === activeId ? ' aria-current="page"' : ''}>${s.name}</a>`).join('')}</nav>`;
}

function kpi([label, value, hint]) {
  return `<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-hint">${hint}</span></div>`;
}

function table(s) {
  return `<div class="table-wrap"><table><thead><tr>${s.cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((c, i) => i === r.length - 1 ? `<td><span class="badge badge-${c[0]}">${c[1]}</span></td>` : `<td${i === 0 ? ' class="mono"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function page(s) {
  return `<!doctype html>
<html lang="fa" dir="rtl" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${s.title} — مرجع سیستم طراحی</title>
  <link rel="stylesheet" href="tokens.css" />
  <link rel="stylesheet" href="reference.css" />
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand"><span class="brand-mark" aria-hidden="true">ج</span><span>مرجع سیستم طراحی — ${s.name}</span></div>
      ${nav(s.id)}
    </header>

    <section class="page-header">
      <h1>${s.title}</h1>
      <p>${s.desc}</p>
    </section>

    <div class="alert alert-warning" role="status">
      <strong>یادآوری تمدید:</strong> اشتراک سازمان تا ۳ روز دیگر به پایان می‌رسد. برای جلوگیری از توقف نوشتن، تمدید کنید.
      <a class="btn btn-primary" href="#states" style="margin-inline-start:auto">تمدید اشتراک</a>
    </div>

    <section class="grid-kpi" aria-label="شاخص‌های کلیدی">
      ${s.kpis.map(kpi).join('\n      ')}
    </section>

    <section class="card">
      <div class="form-row" style="justify-content:space-between;align-items:center">
        <h2>فهرست ${s.name}</h2>
        <div class="form-row">
          <div class="field"><label for="q">جست‌وجو</label><input id="q" type="search" placeholder="نام یا شماره…" /></div>
          <button class="btn btn-secondary" type="button">به‌روزرسانی</button>
          <button class="btn btn-primary" type="button">ثبت جدید</button>
        </div>
      </div>
      ${table(s)}
      <div class="pager">
        <span class="muted">نمایش ۱ تا ۴ از ۲۳ مورد</span>
        <div class="form-row">
          <button class="btn btn-secondary" type="button" disabled>قبلی</button>
          <button class="btn btn-secondary" type="button">بعدی</button>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>فرم ورود داده</h2>
      <div class="form-row">
        <div class="field"><label for="f1">عنوان</label><input id="f1" placeholder="مثلاً فاکتور فروش" /></div>
        <div class="field"><label for="f2">مبلغ (ریال)</label><input id="f2" inputmode="numeric" placeholder="۰" /></div>
        <div class="field"><label for="f3">وضعیت</label><select id="f3"><option>فعال</option><option>غیرفعال</option></select></div>
        <button class="btn btn-primary" type="button">ثبت</button>
        <button class="btn btn-ghost" type="button">انصراف</button>
      </div>
      <p class="footnote">همهٔ فاصله‌ها، رنگ‌ها و شعاع‌ها از توکن‌های معنایی <span class="mono">tokens.css</span> می‌آیند.</p>
    </section>

    <section class="card" id="states">
      <h2>حالت‌های یکدست بارگذاری، خالی، خطا و انقضای اشتراک</h2>
      <div class="states-grid">
        <div class="card">
          <h3 class="muted">بارگذاری</h3>
          <div class="state" aria-busy="true"><span class="spinner" aria-hidden="true"></span><span>در حال بارگذاری…</span></div>
        </div>
        <div class="card">
          <h3 class="muted">اسکلت</h3>
          <div style="display:grid;gap:0.6rem"><span class="skeleton w80"></span><span class="skeleton w60"></span><span class="skeleton"></span></div>
        </div>
        <div class="card">
          <h3 class="muted">خالی</h3>
          <div class="state"><strong>هنوز موردی ثبت نشده است.</strong><span>از دکمهٔ «ثبت جدید» شروع کنید.</span></div>
        </div>
        <div class="card">
          <h3 class="muted">خطا</h3>
          <div class="alert alert-danger" role="alert">ارتباط با سرور برقرار نشد. دوباره تلاش کنید.</div>
        </div>
        <div class="card">
          <h3 class="muted">انقضای اشتراک</h3>
          <div class="alert ${tint.warning}" role="status">اشتراک منقضی شده است؛ نوشتن در این سازمان غیرفعال است.</div>
          <button class="btn btn-primary" type="button">تمدید اشتراک</button>
        </div>
        <div class="card">
          <h3 class="muted">موفقیت</h3>
          <div class="alert alert-success" role="status">تغییرات با موفقیت ذخیره شد.</div>
        </div>
      </div>
    </section>
  </div>
</body>
</html>
`;
}

for (const s of sections) {
  await writeFile(path.join(outDir, s.file), page(s));
}
const index = `<!doctype html>
<html lang="fa" dir="rtl" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>صفحات مرجع هفت بخش — سیستم طراحی</title>
  <link rel="stylesheet" href="tokens.css" />
  <link rel="stylesheet" href="reference.css" />
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand"><span class="brand-mark" aria-hidden="true">ج</span><span>صفحات مرجع سیستم طراحی</span></div>
      ${nav('')}
    </header>
    <section class="page-header">
      <h1>صفحات مرجع هفت بخش</h1>
      <p>ساخته‌شده کد-محور با توکن‌های معنایی <span class="mono">packages/design-tokens</span> و همان الگوهای کامپوننت‌های <span class="mono">@jip/design-system-angular</span>. این صفحه‌ها جایگزین خروجی Stitch (که پاسخ <span class="mono">outcome_unknown</span> داد) هستند.</p>
    </section>
    <section class="states-grid">
      ${sections.map((s) => `<a class="card" href="${s.file}"><h2>${s.name}</h2><p class="muted">${s.desc}</p><span class="muted">${s.file}</span></a>`).join('\n      ')}
    </section>
  </div>
</body>
</html>
`;
await writeFile(path.join(outDir, 'index.html'), index);
console.log('generated', sections.length + 1, 'pages in', path.relative(root, outDir));
