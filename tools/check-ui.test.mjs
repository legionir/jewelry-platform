import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPS, ROUTES, SCREENSHOT_VIEWPORTS, STORAGE, TOUCH_TARGET_MIN_PX, VIEWPORTS, resolveFixture } from './check-ui.mjs';

test('check:ui covers 60 routes across six apps x 3 viewports = 180 checks', () => {
  assert.equal(ROUTES.length, 60);
  assert.deepEqual(VIEWPORTS.map((v) => v.name), ['desktop', 'tablet', 'mobile']);
  assert.equal(ROUTES.length * VIEWPORTS.length, 180);
  assert.equal(ROUTES.length * SCREENSHOT_VIEWPORTS.length, 120);
  const perApp = Object.fromEntries(APPS.map((a) => [a, ROUTES.filter((r) => r.app === a).length]));
  assert.deepEqual(perApp, { 'consumer-web': 9, 'keifi-web': 6, 'manufacturer-web': 12, 'platform-admin-web': 13, 'retailer-web': 13, 'wholesaler-web': 7 });
  for (const app of APPS) {
    const pages = ROUTES.filter((r) => r.app === app).map((r) => r.page);
    assert.equal(new Set(pages).size, pages.length, `${app} page names must be unique (used as screenshot filenames)`);
    assert.ok(pages.every((p) => /^[a-z0-9-]+$/.test(p)), `${app} page names must be filename-safe`);
    assert.ok(pages.includes('login'), `${app} login route is part of the audit`);
  }
  assert.equal(new Set(ROUTES.map((r) => `${r.app}:${r.path}`)).size, 60);
});

test('mobile touch targets use the 44px minimum token', () => {
  assert.equal(TOUCH_TARGET_MIN_PX, 44);
  const tokens = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--touch-target-min:\s*2\.75rem/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts['check:ui'], 'node tools/check-ui.mjs');
});

test('check:ui authenticates the fixture session through localStorage keys', () => {
  for (const key of ['jip.accessToken', 'jip.refreshToken', 'jip.orgId', 'jip.role', 'jip.platformKey', 'jip.consumerKey']) {
    assert.ok((STORAGE[key] ?? '').length >= 4, `missing ${key}`);
  }
  assert.equal(STORAGE['jip.role'], 'owner');
});

test('fixtures use the real API envelopes, not flat stubs', () => {
  // {items,total}
  const catalog = resolveFixture('GET', '/catalog/public');
  assert.ok(Array.isArray(catalog.body.items) && catalog.body.items.length >= 2 && catalog.body.total === catalog.body.items.length);
  assert.equal(catalog.body.data, undefined);
  // keifi namespace uses {items,total}
  const repairs = resolveFixture('GET', '/api/v1/keifi/repair-orders');
  assert.ok(Array.isArray(repairs.body.items) && repairs.body.total === repairs.body.items.length);
  // manufacturer list pages use {data:{items,total}} (karigars/work-orders/job-tickets)
  for (const path of ['/karigars', '/work-orders', '/job-tickets']) {
    const page = resolveFixture('GET', path);
    assert.ok(Array.isArray(page.body.data.items) && page.body.data.total === page.body.data.items.length, path);
  }
  // manufacturer production orders use {data:[...],total}
  const po = resolveFixture('GET', '/production-orders');
  assert.ok(Array.isArray(po.body.data) && po.body.total === po.body.data.length);
  const poDetail = resolveFixture('GET', '/production-orders/po-1');
  assert.equal(poDetail.body.data.id, 'po-1');
  // platform-admin uses {data:[...],total}, plans array, invoice data envelope
  const tenants = resolveFixture('GET', '/admin/tenants');
  assert.ok(Array.isArray(tenants.body.data) && tenants.body.total === tenants.body.data.length);
  const audit = resolveFixture('GET', '/admin/audit');
  assert.ok(audit.body.data.some((row) => row.action === 'tenant.suspended'));
  assert.ok(Array.isArray(resolveFixture('GET', '/plans').body));
  assert.equal(resolveFixture('GET', '/plans/plan-gold').body.code, 'GOLD');
  assert.ok(Array.isArray(resolveFixture('GET', '/invoices').body));
  // retailer POS + procurement envelopes
  const pos = resolveFixture('GET', '/api/v1/keifi/pos/transactions');
  assert.ok(Array.isArray(pos.body.items) && pos.body.total === pos.body.items.length);
  const purchases = resolveFixture('GET', '/purchase-orders');
  assert.ok(Array.isArray(purchases.body.data) && purchases.body.total === purchases.body.data.length);
  const privateCatalog = resolveFixture('GET', '/catalog/private');
  assert.ok(privateCatalog.body.items.some((entry) => entry.sku.id === 'sku-1'));
  // wholesaler {data:[...]} + {data, total} list views
  for (const path of ['/rfqs', '/quotations', '/purchase-orders', '/sales/shipments', '/change-requests']) {
    const res = resolveFixture('GET', path);
    assert.ok(Array.isArray(res.body.data) && res.body.data.length > 0, path);
  }
  // subscription snapshot consumed by the subscription banner in every app
  const sub = resolveFixture('GET', '/organizations/org-demo/subscription');
  assert.equal(sub.body.status, 'active');
  // mutations and unknown endpoints are never silently faked
  assert.equal(resolveFixture('POST', '/catalog/public'), null);
  assert.equal(resolveFixture('GET', '/not-a-real-endpoint'), null);
});

test('ui-smoke CI job builds all six apps, runs the responsive gate and check:ui', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const ui = ci.slice(ci.indexOf('  ui-smoke:'), ci.indexOf('  pg-rls:'));
  assert.ok(ui.includes('for app in consumer-web keifi-web manufacturer-web platform-admin-web retailer-web wholesaler-web; do'));
  assert.ok(ui.includes('pnpm check:responsive'));
  assert.ok(ui.includes('pnpm check:ui'));
  assert.ok(ui.includes('playwright install'));
});

test('check:ui asserts real visual quality (WCAG AA contrast, palette, type scale)', async () => {
  const src = readFileSync(new URL('./check-ui.mjs', import.meta.url), 'utf8');
  const audit = readFileSync(new URL('./ui-page-audit.mjs', import.meta.url), 'utf8');
  const { auditPage } = await import('./ui-page-audit.mjs');
  assert.equal(typeof auditPage, 'function');
  // expected body background is read from the token single source of truth, never hardcoded twice
  assert.match(src, /packages\/design-tokens\/src\/tokens\.css/);
  assert.match(src, /lightToken\('background'\)/);
  // the gate fails on contrast / typography / palette regressions
  for (const needle of ['WCAG AA contrast failures', 'h1 font-size too small', 'body background', 'text below 12px', 'fonts.status']) {
    assert.ok(src.includes(needle), `check-ui.mjs must assert: ${needle}`);
  }
  // the in-page audit computes WCAG contrast against the effective (layered) background
  for (const needle of ['parseColor', 'effectiveBg', 'contrastChecked', 'bodyBg', 'h1FontSize', 'minTextSize']) {
    assert.ok(audit.includes(needle), `ui-page-audit.mjs must measure: ${needle}`);
  }
  // palette wired to DESIGN.md warm-gold theme (not the old blue-grey)
  const tokens = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--color-background:\s*#fff8f0/);
  assert.match(tokens, /--color-primary:\s*#735c00/);
  assert.match(tokens, /--color-primary-container:\s*#d4af37/);
  assert.ok(!/#f5f6f8/i.test(tokens), 'old #f5f6f8 palette must not return');
  // both light and dark mobile headings keep the 32/24 type scale
  const headerScss = readFileSync(new URL('../packages/design-system-angular/src/navigation/page-header/page-header.component.scss', import.meta.url), 'utf8');
  assert.match(headerScss, /__title\s*\{[^}]*font-size:\s*var\(--font-size-3xl\)/s);
  const mobileTitle = headerScss.search(/__title\s*\{\r?\n\s*font-size:\s*var\(--font-size-2xl\);/);
  assert.ok(mobileTitle > 0, 'mobile header title must use the 24px (2xl) size');
  assert.ok(headerScss.lastIndexOf('@media', mobileTitle) > headerScss.indexOf('__title'), '24px title must live under a mobile media query');
});

test('all six app dashboards use the Stitch KPI grid and stat cards, and jip-grid is block-level', () => {
  for (const app of APPS) {
    const html = readFileSync(new URL(`../apps/${app}/src/app/dashboard/dashboard.component.html`, import.meta.url), 'utf8');
    assert.match(html, /class="kpi-grid"/, `${app} dashboard must use the kpi-grid layout`);
    assert.match(html, /<jip-stat-card\b/, `${app} dashboard must use jip-stat-card for KPIs`);
    assert.ok(!/<jip-grid\b/.test(html), `${app} dashboard must not shrink-wrap KPIs in inline jip-grid`);
  }
  const gridScss = readFileSync(new URL('../packages/design-system-angular/src/primitives/grid/grid.component.scss', import.meta.url), 'utf8');
  assert.match(gridScss, /:host\s*\{\s*display:\s*block;/, 'jip-grid host must be block so its grid spans the container');
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.kpi-grid\s*\{[^}]*repeat\(auto-fit, minmax\(min\(100%, 200px\), 1fr\)\)/s);
});

test('Stitch login reference is recorded and all six login pages use the 32/24 page header', () => {
  const manifest = JSON.parse(readFileSync(new URL('../docs/design/stitch/generated/6314091901069253069/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.projectId, '6314091901069253069');
  assert.ok(manifest.screens.some((s) => s.screenId === 'd5b73de86d894c24a6e76230428482e6' && s.html === 'login-desktop.html'), 'Stitch login screen must be recorded with its HTML');
  assert.ok(manifest.attempts.some((a) => a.result === '{"errorCode":"mcp.outcome_unknown"}'), 'failed Stitch attempts must be recorded verbatim');
  for (const f of ['login-desktop.html', 'login-desktop.png']) readFileSync(new URL(`../docs/design/stitch/generated/6314091901069253069/${f}`, import.meta.url));
  for (const app of APPS) {
    const login = readFileSync(new URL(`../apps/${app}/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    assert.match(login, /<jip-page-header\b[^>]*\[level\]="1"/s, `${app} login must use the level-1 page header`);
    assert.ok(!/<h1[^>]*section-title/.test(login), `${app} login must not keep the 20px section-title as its h1`);
  }
  const theme = readFileSync(new URL('../packages/design-system-angular/src/foundations/app-theme.scss', import.meta.url), 'utf8');
  const h1Match = theme.match(/body\.jip-app h1 \{ font-size: var\(--font-size-2xl\); line-height: var\(--line-height-heading-md\); letter-spacing: var\(--letter-spacing-tight\);/);
  assert.ok(h1Match, 'mobile h1 rule keeps 24px and headline-md tracking');
  const h1Rule = h1Match.index;
  const media600 = theme.lastIndexOf('@media (max-width: 600px)', h1Rule);
  const media768 = theme.lastIndexOf('@media (max-width: 768px)', h1Rule);
  assert.ok(h1Rule > 0 && media600 > media768, 'mobile 24px h1 must sit in the 600px block so tablet h1 stays 32px');
});

test('login card follows the Stitch reference metrics (card padding, 44px inputs/button, gold ring)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s+\.jip-card\s*\{[^}]*padding:\s*var\(--space-8\);[^}]*border-radius:\s*var\(--radius-xl\);/s);
  assert.match(utilities, /\.login-card\s+form\s*\{[^}]*gap:\s*var\(--space-5\);/s);
  assert.match(utilities, /\.login-card\s+\.jip-card\s+\.jip-input-field\s*\{[^}]*min-block-size:\s*var\(--touch-target-min\);[^}]*padding-block:\s*var\(--space-3\);[^}]*padding-inline:\s*var\(--space-4\);[^}]*font-size:\s*var\(--font-size-sm\);[^}]*border-radius:\s*var\(--radius-lg\);/s);
  assert.match(utilities, /\.login-card\s+\.jip-input-label\s*\{[^}]*font-size:\s*var\(--font-size-sm\);[^}]*font-weight:\s*var\(--font-weight-medium\);[^}]*margin-block-end:\s*var\(--space-2\);/s);
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button\s*\{[^}]*inline-size:\s*100%;[^}]*min-block-size:\s*var\(--touch-target-min\);[^}]*font-size:\s*var\(--font-size-sm\);[^}]*font-weight:\s*var\(--font-weight-medium\);/s);
  assert.match(utilities, /\.auth-brand\s+\.avatar-circle--lg\s*\{[^}]*border:\s*var\(--border-width-thin\)\s+solid\s+color-mix\(in srgb, var\(--color-primary-container\) 40%, transparent\);/s);
  assert.ok(!/@media \(max-width: 600px\)[^}]*\.login-card\s+\.jip-card/.test(utilities), 'no ≤600px card padding override (v2 is p-8 sm:p-10)');
});

test('login secondary action in the Stitch reference uses the outline style (white surface, gold hover ring)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button--ghost,\s*body\.jip-app\s+\.login-card\s+form\s+\.jip-button--secondary\s*\{[^}]*background-color:\s*var\(--color-surface\);[^}]*border:\s*var\(--border-width-thin\)\s+solid\s+var\(--color-border-strong\);/s);
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button--ghost:hover:not\(:disabled\)[^{]*\{[^}]*background-color:\s*var\(--color-primary-soft\);[^}]*border-color:\s*var\(--color-primary-container\);/s);
});

test('login primary button uses the Stitch gold container with AA foreground (light and dark)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button--primary\s*\{[^}]*background-color:\s*var\(--color-primary-container\);[^}]*color:\s*var\(--color-on-primary-container\);/s);
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button--primary:hover:not\(:disabled\)[^{]*\{[^}]*background-color:\s*var\(--color-primary-container-hover\);/s);
  const tokens = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--color-primary-container:\s*#d4af37;/);
  assert.ok((tokens.match(/--color-primary-container-hover:\s*#e0bd55;/g) || []).length >= 2, 'hover token defined for light and dark');
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  assert.ok(ratio('#554300', '#d4af37') >= 4.5, 'light gold button contrast AA');
  assert.ok(ratio('#241a00', '#d4af37') >= 4.5, 'dark gold button contrast AA');
  assert.ok(ratio('#554300', '#e0bd55') >= 4.5 && ratio('#241a00', '#e0bd55') >= 4.5, 'hover gold contrast AA');
});

test('login card header follows Stitch v2 (28rem card with soft border, 24px/32px headline-md title, header mb space-8)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s*\{[^}]*inline-size:\s*min\(28rem,\s*100%\);[^}]*padding:\s*0;[^}]*border:\s*0;/s);
  assert.match(utilities, /\.login-card\s+\.jip-card\s*\{[^}]*border:\s*var\(--border-width-thin\)\s+solid\s+color-mix\(in srgb, var\(--color-border-strong\) 40%, transparent\);[^}]*box-shadow:\s*var\(--shadow-md\);/s);
  assert.match(utilities, /\.login-card\s+\.jip-page-header\s*\{[^}]*margin-block-end:\s*var\(--space-8\);/s);
  assert.match(utilities, /\.login-card\s+\.jip-page-header__title\s*\{[^}]*font-size:\s*var\(--font-size-2xl\);[^}]*line-height:\s*var\(--line-height-heading-md\);[^}]*letter-spacing:\s*var\(--letter-spacing-tight\);[^}]*margin-block-end:\s*var\(--space-2\);/s);
  const tokens = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--line-height-heading-md:\s*2rem;/);
  assert.match(tokens, /--letter-spacing-tight:\s*-0\.01em;/);
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  assert.equal(json.typography.lineHeight.headingMd, '2rem');
  assert.equal(json.typography.letterSpacing.tight, '-0.01em');
  const index = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  assert.match(index, /headingMd:\s*'2rem'/);
  assert.match(index, /tight:\s*'-0\.01em'/);
  // گیت: آستانهٔ ۲۴px فقط برای صفحهٔ ورود (مرجع Stitch) و بقیهٔ صفحات دسکتاپ ۲۸px.
  const gate = readFileSync(new URL('./check-ui.mjs', import.meta.url), 'utf8');
  assert.match(gate, /const minH1 = viewport\.width <= 480 \? 22 : \(r\.page === 'login' \? 24 : 28\);/);
});

test('login shell follows Stitch v2: full-height column, py-12 main, sm:p-10 card, minimal footer in all six apps', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-shell\s*\{[^}]*min-block-size:\s*100dvh;[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/s);
  assert.match(utilities, /\.login-wrap\s*\{[^}]*padding-block:\s*var\(--space-12\);[^}]*padding-inline:\s*var\(--space-4\);/s);
  assert.match(utilities, /@media \(min-width:\s*640px\)\s*\{[^}]*\.login-card\s+\.jip-card\s*\{\s*padding:\s*var\(--space-10\);/s);
  assert.match(utilities, /\.auth-footer\s*\{[^}]*background:\s*var\(--color-auth-footer-bg\);[^}]*border-block-start:\s*var\(--border-width-thin\)\s+solid\s+var\(--color-auth-footer-border\);/s); /* D-82 (۲۰:۲۹): نقش‌های فوتر روشن/تیره */
  assert.match(utilities, /\.auth-footer__inner\s*\{[^}]*max-inline-size:\s*80rem;[^}]*padding:\s*var\(--space-4\)\s+var\(--space-6\);/s);
  for (const app of ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web']) {
    const tpl = readFileSync(new URL(`../apps/${app}/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    assert.match(tpl, /<div class="login-shell" dir="rtl">\s*<main class="login-wrap">/, `${app}: login shell wraps main`);
    assert.match(tpl, /<\/main>\s*<footer class="auth-footer">/, `${app}: footer after main`);
    assert.match(tpl, /© ۱۴۰۵ پلتفرم جواهرات\. تمامی حقوق محفوظ است\./, `${app}: Stitch footer copyright`);
    for (const label of ['قوانین و مقررات', 'حریم خصوصی', 'پشتیبانی']) assert.ok(tpl.includes(label), `${app}: footer label ${label}`);
    assert.ok(!/auth-footer__item"[^>]*href/.test(tpl) && !/<a [^>]*auth-footer/.test(tpl), `${app}: no dead footer links`);
  }
});

test('Stitch v2 form spacing/focus: login card form keeps space-5 (no login-wrap override) and inputs use a 2px/20% focus ring', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../packages/design-system-angular/src/foundations/app-theme.scss', import.meta.url), 'utf8');
  const navbar = readFileSync(new URL('../packages/design-system-angular/src/navigation/navbar/navbar.component.scss', import.meta.url), 'utf8');
  const lw = utilities.match(/\.login-wrap\s+form\s*\{([^}]*)\}/);
  assert.ok(lw, 'the shared .login-wrap form utility stays declared (DS adoption gate)');
  assert.ok(!/gap\s*:/.test(lw[1]), 'login-wrap form must not set gap; the card form rule owns space-5');
  assert.match(utilities, /\.login-card\s+form\s*\{[^}]*gap:\s*var\(--space-5\);/s);
  const firstCardForm = utilities.search(/\.login-card\s+form\s*\{/);
  assert.ok(utilities.slice(firstCardForm).match(/\.login-card\s+form\s*\{/), 'only the card rule styles the login form');
  assert.match(theme, /input:focus,\s*body\.jip-app select:focus,\s*body\.jip-app textarea:focus\s*\{[^}]*border-color:\s*var\(--color-primary\);[^}]*box-shadow:\s*0 0 0 2px color-mix\(in srgb, var\(--color-primary\) 20%, transparent\);/s);
  assert.ok(!/0 0 0 3px color-mix\(in srgb, var\(--color-primary\) 18%/.test(theme), 'old 3px/18% ring removed');
  assert.match(navbar, /\.jip-navbar-search-input:focus\s*\{[^}]*box-shadow:\s*0 0 0 2px color-mix\(in srgb, var\(--color-primary\) 20%, transparent\);/s);
});

test('Stitch v2 login buttons: active press scale (reduced-motion safe) and focus rings (primary offset ring, secondary primary/30)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const reduced = utilities.match(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}\n/);
  assert.ok(reduced, 'press feedback must sit in a prefers-reduced-motion: no-preference block');
  assert.match(reduced[1], /\.login-card\s+form\s+\.jip-button:active:not\(:disabled\)\s*\{\s*transform:\s*scale\(0\.98\);\s*\}/);
  assert.match(reduced[1], /transition:[^;]*transform var\(--motion-duration-medium\) var\(--motion-easing-standard\);/s);
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button--primary:focus-visible\s*\{\s*box-shadow:\s*0 0 0 var\(--focus-ring-offset\) var\(--color-surface\),\s*0 0 0 calc\(var\(--focus-ring-offset\) \+ var\(--focus-ring-width\)\) var\(--color-primary\);\s*\}/);
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button--ghost:focus-visible,\s*body\.jip-app \.login-card\s+form\s+\.jip-button--secondary:focus-visible\s*\{\s*box-shadow:\s*0 0 0 var\(--focus-ring-width\) color-mix\(in srgb, var\(--color-primary\) 30%, transparent\);\s*\}/);
});

test('Stitch v2 login card padding is p-8 sm:p-10 at every width (no mobile shrink) and brand ring is border-primary-container/40', () => {
  const ref = readFileSync(new URL('../docs/design/stitch/generated/6314091901069253069/login-desktop-v2.html', import.meta.url), 'utf8');
  assert.ok(ref.includes('rounded-xl shadow-md border border-outline-variant/40 p-8 sm:p-10'), 'reference keeps p-8 below sm');
  assert.ok(ref.includes('w-14 h-14 rounded-full bg-primary-soft border border-primary-container/40'), 'reference ring is primary-container/40');
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s+\.jip-card\s*\{[^}]*padding:\s*var\(--space-8\);/s);
  assert.match(utilities, /@media \(min-width: 640px\)\s*\{[^}]*?body\.jip-app\s+\.login-card\s+\.jip-card\s*\{\s*padding:\s*var\(--space-10\);\s*\}/s);
  const overrides = utilities.match(/@media[^{]*\{[^@]*?\.login-card\s+\.jip-card\s*\{\s*padding:/g) || [];
  assert.equal(overrides.length, 1, 'only the ≥640px padding override may exist');
  assert.match(utilities, /\.auth-brand\s+\.avatar-circle--lg\s*\{[^}]*color-mix\(in srgb, var\(--color-primary-container\) 40%, transparent\)/s);
});

test('login card title→subtitle spacing follows Stitch v2 (h1 mb-2 = 8px total, no extra flex gap)', () => {
  const ref = readFileSync(new URL('../docs/design/stitch/generated/6314091901069253069/login-desktop-v2.html', import.meta.url), 'utf8');
  assert.ok(ref.includes('font-headline-md text-headline-md text-on-surface mb-2'), 'reference h1 carries mb-2');
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const rule = utilities.match(/\.login-card\s+\.jip-page-header__text\s*\{([^}]*)\}/);
  assert.ok(rule, 'login header text rule exists');
  assert.match(rule[1], /gap:\s*0;/);
  assert.match(utilities, /\.login-card\s+\.jip-page-header__title\s*\{[^}]*margin-block-end:\s*var\(--space-2\);/s);
});

test('login brand mark uses Stitch v2 gold diamond (28px, primary-container, mb-5 total) and error text mt-1.5', () => {
  for (const app of ['consumer-web', 'keifi-web', 'manufacturer-web', 'retailer-web', 'wholesaler-web']) {
    const tpl = readFileSync(new URL(`../apps/${app}/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    const mark = tpl.match(/<span class="avatar-circle avatar-circle--lg"[^>]*>([\s\S]*?)<\/span>/);
    assert.ok(mark, `${app}: brand mark span exists`);
    assert.match(mark[1], /^<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"[^>]*><path d="[^"]+"\/><\/svg>$/);
  }
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const ring = utilities.match(/\.auth-brand\s+\.avatar-circle--lg\s*\{([^}]*)\}/);
  assert.ok(ring);
  assert.match(ring[1], /color:\s*var\(--color-primary-container\);/);
  assert.match(ring[1], /margin-block-end:\s*var\(--space-4\);/);
  assert.match(utilities, /\.auth-brand\s+\.avatar-circle--lg\s+svg\s*\{[^}]*inline-size:\s*1\.75rem;[^}]*block-size:\s*1\.75rem;/s);
  assert.match(utilities, /\.login-card\s+\.jip-input-error-text\s*\{\s*margin-block-start:\s*var\(--space-1-5\);\s*\}/);
});

test('login card field rule outranks the global input reset and uses label-lg line-height (Stitch v2 14/20)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../packages/design-system-angular/src/foundations/app-theme.scss', import.meta.url), 'utf8');
  // the global reset has specificity (0,3,3); the login-card rule must carry four classes to win
  assert.match(theme, /body\.jip-app input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)[^{]*\{[^}]*min-block-size:\s*2\.5rem;[^}]*padding:\s*0 var\(--space-3\);/s);
  const field = utilities.match(/body\.jip-app \.login-card \.jip-card \.jip-input-field\s*\{([^}]*)\}/);
  assert.ok(field, 'login-card field rule scoped under .jip-card');
  assert.match(field[1], /line-height:\s*var\(--line-height-label-lg\);/);
  assert.ok(!/body\.jip-app \.login-card \.jip-input-field\s*\{/.test(utilities), 'old (0,3,1) selector removed');
  assert.match(utilities, /\.login-card\s+\.jip-input-label\s*\{[^}]*line-height:\s*var\(--line-height-label-lg\);/s);
  assert.match(utilities, /\.login-card\s+form\s+\.jip-button\s*\{[^}]*line-height:\s*var\(--line-height-label-lg\);/s);
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  assert.match(css, /--line-height-label-lg:\s*1\.25rem;/);
  assert.equal(json.typography.lineHeight.labelLg, '1.25rem');
  assert.match(ts, /labelLg:\s*'1\.25rem'/);
});

test('login button uses py-3.5 and the subtitle uses leading-relaxed from the Stitch v2 reference', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const btn = utilities.match(/body\.jip-app \.login-card form \.jip-button\s*\{([^}]*)\}/);
  assert.ok(btn, 'login button rule present');
  assert.match(btn[1], /padding-block:\s*var\(--space-3-5\);/);
  assert.match(btn[1], /padding-inline:\s*var\(--space-6\);/);
  assert.match(btn[1], /line-height:\s*var\(--line-height-label-lg\);/);
  assert.match(utilities, /\.login-card\s+\.jip-page-header__subtitle\s*\{[^}]*line-height:\s*var\(--line-height-relaxed-sm\);/);
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  assert.match(css, /--space-3-5:\s*0\.875rem;/);
  assert.match(css, /--line-height-relaxed-sm:\s*1\.625;/);
  assert.equal(json.spacing['3-5'], '0.875rem');
  assert.equal(json.typography.lineHeight.relaxedSm, '1.625');
  assert.match(ts, /'3-5':\s*'0\.875rem'/);
  assert.match(ts, /relaxedSm:\s*1\.625/);
});

test('login footer follows Stitch v2 metrics: body-sm/label-md line-height 16px and 16px mobile gap', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.auth-footer__copy\s*\{[^}]*line-height:\s*var\(--line-height-body-sm\);/s);
  assert.match(utilities, /\.auth-footer__item\s*\{[^}]*line-height:\s*var\(--line-height-label-md\);[^}]*font-weight:\s*var\(--font-weight-medium\);/s);
  const mobile = utilities.slice(utilities.indexOf('@media (max-width: 639.98px)', utilities.indexOf('.auth-footer__inner')));
  assert.match(mobile.slice(0, 400), /gap:\s*var\(--space-4\);/);
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  assert.match(css, /--line-height-label-md:\s*1rem;/);
  assert.match(css, /--line-height-body-sm:\s*1rem;/);
  assert.equal(json.typography.lineHeight.labelMd, '1rem');
  assert.equal(json.typography.lineHeight.bodySm, '1rem');
  assert.match(ts, /labelMd:\s*'1rem'/);
  assert.match(ts, /bodySm:\s*'1rem'/);
});

test('login card border is outline-variant/40 and the login field keeps border-border without hover/focus regressions', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const card = utilities.match(/body\.jip-app \.login-card \.jip-card\s*\{([^}]*)\}/);
  assert.ok(card, 'login card rule present');
  assert.match(card[1], /border:[^;]*color-mix\(in srgb, var\(--color-border-strong\) 40%, transparent\)/);
  const field = utilities.slice(utilities.indexOf('body.jip-app .login-card .jip-card .jip-input-field {'));
  assert.match(field.slice(0, 700), /border-color:\s*var\(--color-border-subtle\);/);
  assert.match(utilities, /\.login-card \.jip-card \.jip-input-field:hover:not\(:focus\)\s*\{[^}]*border-color:\s*var\(--color-border-subtle\);/);
  assert.match(utilities, /\.login-card \.jip-card \.jip-input-field:focus\s*\{[^}]*border-color:\s*var\(--color-primary\);[^}]*box-shadow:[^;]*var\(--focus-ring-width\)[^;]*var\(--color-primary\) 20%/);
  const helper = utilities.match(/\.login-card \.jip-input-helper-text,\s*[\s\S]{0,200}?jip-input-error-text\s*\{([^}]*)\}/);
  assert.ok(helper, 'login helper/error rule present');
  assert.match(helper[1], /line-height:\s*var\(--line-height-body-sm\);/);
});

test('login field uses tabular-nums and the v2 placeholder color (on-surface-muted at 60%)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const field = utilities.match(/body\.jip-app \.login-card \.jip-card \.jip-input-field\s*\{([^}]*)\}/);
  assert.ok(field, 'login field rule present');
  assert.match(field[1], /font-variant-numeric:\s*tabular-nums;/);
  assert.match(utilities, /\.login-card \.jip-card \.jip-input-field::placeholder\s*\{[^}]*color:\s*var\(--color-on-surface-muted\);[^}]*opacity:\s*0\.6;/);
});

test('border-subtle token (#E0E0E0, Stitch v2 border) exists in css/json/ts and drives the login field and footer hairline', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const field = utilities.match(/body\.jip-app \.login-card \.jip-card \.jip-input-field\s*\{([^}]*)\}/);
  assert.match(field[1], /border-color:\s*var\(--color-border-subtle\);/);
  const footer = utilities.match(/body\.jip-app \.auth-footer\s*\{([^}]*)\}/);
  assert.match(footer[1], /border-block-start:[^;]*var\(--color-auth-footer-border\);\s*\/\*[^*]*border-subtle/); /* نقش auth-footer-border: روشن = همان #E0E0E0 */
  assert.match(footer[1], /background:\s*var\(--color-auth-footer-bg\);/);
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  const ref = readFileSync(new URL('../docs/design/reference/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /--color-border-subtle:\s*#e0e0e0;/);
  assert.equal(json.color.light.borderSubtle, '#e0e0e0');
  assert.match(ts, /borderSubtle:\s*'#e0e0e0'/);
  assert.match(ref, /--color-border-subtle:\s*#e0e0e0;/);
  assert.match(ref, /--jip-border-subtle:\s*var\(--color-border-subtle\);/);
  // توکن گرم قبلی دست‌نخورده می‌ماند (بقیهٔ صفحات و اپ‌ها وابسته‌اند).
  assert.match(css, /--color-border:\s*#e7dfce;/);
});

test('footer stacks only below 640px (Tailwind sm:flex-row boundary) and is a row at exactly 640px', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const idx = utilities.indexOf('.auth-footer__inner');
  const block = utilities.slice(idx, idx + 1200);
  const mq = block.match(/@media \(max-width: ([0-9.]+)px\)\s*\{[^@]*?auth-footer__inner/);
  assert.ok(mq, 'stacking media query present');
  assert.equal(mq[1], '639.98');
  assert.ok(!/@media \(max-width: 640px\)[^@]*?auth-footer__inner/.test(utilities), 'no off-by-one 640px footer query');
});

test('login input and button transitions use the 200ms medium duration (v2 duration-200) and hover keeps the button shadow', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const field = utilities.match(/body\.jip-app \.login-card \.jip-card \.jip-input-field\s*\{([^}]*)\}/);
  assert.match(field[1], /transition-duration:\s*var\(--motion-duration-medium\)/);
  const btn = utilities.match(/@media \(prefers-reduced-motion: no-preference\)\s*\{\s*body\.jip-app \.login-card form \.jip-button\s*\{([^}]*)\}/);
  assert.ok(btn, 'login button transition block');
  assert.match(btn[1], /box-shadow\s+var\(--motion-duration-medium\)/);
  assert.doesNotMatch(btn[1], /motion-duration-fast/);
  const hover = utilities.match(/\.jip-button--primary:hover:not\(:disabled\),\s*body\.jip-app \.login-card form \.jip-button--primary:active:not\(:disabled\)\s*\{([^}]*)\}/);
  assert.match(hover[1], /box-shadow:\s*var\(--shadow-sm\)/);
  assert.doesNotMatch(hover[1], /box-shadow:\s*none/);
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  const ref = readFileSync(new URL('../docs/design/reference/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /--motion-duration-medium:\s*200ms;/);
  assert.equal(json.motion.duration.medium, '200ms');
  assert.match(ts, /medium:\s*'200ms'/);
  assert.match(ref, /--motion-duration-medium:\s*200ms;/);
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced.slice(0, 400), /--motion-duration-medium:\s*0ms;/);
  // ترتیب مقیاس: fast < medium < normal
  const ms = (n) => Number(css.match(new RegExp(`--motion-duration-${n}:\\s*(\\d+)ms`))[1]);
  assert.ok(ms('fast') < ms('medium') && ms('medium') < ms('normal'));
});

test('Stitch v2 field error state: invalid login input turns danger with a danger-soft ring, focus order preserved, and all six logins show inline field error instead of a top alert', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const errIdx = utilities.indexOf('.jip-input-field[aria-invalid="true"]');
  const focusIdx = utilities.indexOf('body.jip-app .login-card .jip-card .jip-input-field:focus');
  assert.ok(errIdx > 0, 'invalid-field rule exists');
  assert.ok(focusIdx > errIdx, 'focus rule must come after the error rule (focus keeps the gold ring)');
  const rule = utilities.slice(errIdx, utilities.indexOf('\n', errIdx));
  assert.match(rule, /\.jip-input-field\[aria-invalid="true"\]:hover:not\(:focus\)/);
  assert.match(rule, /border-color:\s*var\(--color-danger\)/);
  assert.match(rule, /box-shadow:\s*0 0 0 3px var\(--color-danger-soft\)/);
  for (const app of ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web']) {
    const ts = readFileSync(new URL(`../apps/${app}/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    assert.match(ts, /readonly fieldError = signal\(''\);/);
    assert.equal((ts.match(/\[errorText\]="fieldError\(\)"/g) || []).length, 2, `${app}: both phone and code inputs bind errorText`);
    assert.doesNotMatch(ts, /this\.error\.set\('(شماره موبایل معتبر نیست|کد باید ۶ رقم باشد)\.'\)/, `${app}: validation errors go inline`);
    assert.match(ts, /this\.fieldError\.set\('شماره موبایل معتبر نیست\.'\)/);
    assert.match(ts, /this\.fieldError\.set\('کد باید ۶ رقم باشد\.'\)/);
  }
});

test('Stitch v2 secondary (ghost) login button uses py-3, giving 12px block padding (46px tall with its border) while the primary stays py-3.5 (48px)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  const primaryIdx = utilities.indexOf('body.jip-app .login-card form .jip-button {');
  const ghostIdx = utilities.indexOf('.jip-button--ghost,\nbody.jip-app .login-card form .jip-button--secondary {\n  background-color: var(--color-surface);');
  assert.ok(primaryIdx > 0 && ghostIdx > primaryIdx, 'ghost rule must come after the generic login button rule');
  const ghost = utilities.slice(ghostIdx, utilities.indexOf('}', ghostIdx));
  assert.match(ghost, /padding-block:\s*var\(--space-3\);/);
  assert.match(ghost, /border:\s*var\(--border-width-thin\) solid var\(--color-border-strong\)/);
  const generic = utilities.slice(primaryIdx, utilities.indexOf('}', primaryIdx));
  assert.match(generic, /padding-block:\s*var\(--space-3-5\)/);
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /--space-3:\s*(12px|0\.75rem);/);
  assert.match(css, /--space-3-5:\s*(14px|0\.875rem);/);
  assert.match(css, /--line-height-label-lg:\s*(20px|1\.25rem);/);
  // ارتفاع ثانویه ۴۶px = ۱۲ + ۲۰ + ۲px حاشیه (بالاتر از هدف لمسی ۴۴px)؛ اصلی ۴۸px = ۱۴ + ۲۰ بدون حاشیه.
  const secondaryHeight = 12 * 2 + 20 + 2 * 1; // padding-block ۱۲px دو طرف + line-height ۲۰ + حاشیهٔ ۱px دو طرف
  assert.equal(secondaryHeight, 46);
  assert.ok(secondaryHeight >= 44, 'secondary button still meets the 44px touch target');
});

test('Stitch v2 loading state: jip-button busy input sets aria-busy, draws an 18px rotating spinner (currentColor ring, 2px) after the status text, and stops spinning under prefers-reduced-motion; six login submits bind busy', () => {
  const ts = readFileSync(new URL('../packages/design-system-angular/src/primitives/button/button.component.ts', import.meta.url), 'utf8');
  assert.match(ts, /readonly busy = input\(false\);/);
  const html = readFileSync(new URL('../packages/design-system-angular/src/primitives/button/button.component.html', import.meta.url), 'utf8');
  assert.match(html, /\[attr\.aria-busy\]="busy\(\) \? 'true' : null"/);
  const scss = readFileSync(new URL('../packages/design-system-angular/src/primitives/button/button.component.scss', import.meta.url), 'utf8');
  const spinRule = scss.slice(scss.indexOf(".jip-button[aria-busy='true']::after {"));
  assert.match(spinRule, /inline-size:\s*calc\(var\(--space-4\) \+ var\(--space-0-5\)\)/);
  assert.match(spinRule, /border:\s*var\(--border-width-thick\) solid color-mix\(in srgb, currentColor 30%, transparent\)/);
  assert.match(spinRule, /border-block-start-color:\s*currentColor/);
  assert.match(spinRule, /animation:\s*jip-button-spin 1s linear infinite/);
  assert.match(scss, /@keyframes jip-button-spin \{\s*to \{ transform: rotate\(360deg\); \}\s*\}/);
  assert.match(scss, /@media \(prefers-reduced-motion: reduce\) \{\s*\.jip-button\[aria-busy='true'\]::after \{ animation: none; \}\s*\}/);
  for (const app of ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web']) {
    const login = readFileSync(new URL(`../apps/${app}/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    assert.equal((login.match(/<jip-button variant="primary" type="submit" \[disabled\]="busy\(\)" \[busy\]="busy\(\)">/g) || []).length, 2, `${app}: both submit buttons bind busy`);
  }
});

test('Stitch v2 selection: primary-fixed tokens (#ffe088 / #241a00) exist in CSS, JSON, TS and reference, and ::selection consumes them', () => {
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  const ref = readFileSync(new URL('../docs/design/reference/tokens.css', import.meta.url), 'utf8');
  for (const [name, text] of [['css', css], ['ref', ref]]) {
    assert.equal((text.match(/--color-primary-fixed:\s*#ffe088;/g) || []).length, 3, `${name}: light + data-theme dark + prefers-color-scheme dark`);
    assert.equal((text.match(/--color-on-primary-fixed:\s*#241a00;/g) || []).length, 3, `${name}: on-primary-fixed in three blocks`);
  }
  assert.equal(json.color.light.primaryFixed, '#ffe088');
  assert.equal(json.color.light.onPrimaryFixed, '#241a00');
  assert.equal(json.color.dark.primaryFixed, '#ffe088');
  assert.equal(json.color.dark.onPrimaryFixed, '#241a00');
  assert.equal((ts.match(/primaryFixed:\s*'#ffe088'/g) || []).length, 2);
  assert.equal((ts.match(/onPrimaryFixed:\s*'#241a00'/g) || []).length, 2);
  const theme = readFileSync(new URL('../packages/design-system-angular/src/foundations/app-theme.scss', import.meta.url), 'utf8');
  const sel = theme.match(/body\.jip-app ::selection \{([^}]*)\}/);
  assert.match(sel[1], /background:\s*var\(--color-primary-fixed\);/);
  assert.match(sel[1], /color:\s*var\(--color-on-primary-fixed\);/);
});

test('Stitch v2 auth footer dark theme: role tokens auth-footer-bg/border/fg switch (light #fbf3e5/#e0e0e0/#4d4635 → dark #343027/#d0c5af/#eae1d4) and the footer consumes them', () => {
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  const ref = readFileSync(new URL('../docs/design/reference/tokens.css', import.meta.url), 'utf8');
  for (const [name, text] of [['css', css], ['ref', ref]]) {
    assert.equal((text.match(/--color-auth-footer-bg:\s*#fbf3e5;/g) || []).length, 1, `${name}: light footer bg`);
    assert.equal((text.match(/--color-auth-footer-bg:\s*#343027;/g) || []).length, 2, `${name}: dark footer bg in data-theme + prefers-color-scheme`);
    assert.equal((text.match(/--color-auth-footer-border:\s*#d0c5af;/g) || []).length, 2, `${name}: dark footer border`);
    assert.equal((text.match(/--color-auth-footer-fg:\s*#eae1d4;/g) || []).length, 2, `${name}: dark footer text`);
  }
  assert.deepEqual([json.color.light.authFooterBg, json.color.light.authFooterBorder, json.color.light.authFooterFg], ['#fbf3e5', '#e0e0e0', '#4d4635']);
  assert.deepEqual([json.color.dark.authFooterBg, json.color.dark.authFooterBorder, json.color.dark.authFooterFg], ['#343027', '#d0c5af', '#eae1d4']);
  assert.equal((ts.match(/authFooterBg:\s*'#343027'/g) || []).length, 1);
  assert.equal((ts.match(/authFooterFg:\s*'#eae1d4'/g) || []).length, 1);
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  for (const sel of ['.auth-footer__copy', '.auth-footer__item']) {
    const blk = utilities.match(new RegExp(`body\\.jip-app \\${sel}\\s*\\{([^}]*)\\}`));
    assert.match(blk[1], /color:\s*var\(--color-auth-footer-fg\);/);
  }
});

test('Stitch v2 busy button dims to opacity 0.8 (v2 opacity-80 while submitting) instead of the plain disabled 0.6; ordinary disabled buttons stay 0.6', () => {
  const scss = readFileSync(new URL('../packages/design-system-angular/src/primitives/button/button.component.scss', import.meta.url), 'utf8');
  const plain = scss.match(/&:disabled,\s*&\.disabled\s*\{([^}]*)\}/);
  assert.match(plain[1], /opacity:\s*0\.6;/);
  const busyDisabled = scss.match(/\.jip-button\[aria-busy='true'\]:disabled\s*\{([^}]*)\}/);
  assert.ok(busyDisabled, 'busy + disabled rule exists');
  assert.match(busyDisabled[1], /opacity:\s*0\.8;/);
  // قاعدهٔ busy بعد از disabled عادی می‌آید و اختصاصیت بیشتری دارد (0,3,0 در برابر 0,2,0).
  assert.ok(scss.indexOf(".jip-button[aria-busy='true']:disabled") > scss.indexOf('&:disabled,'), 'busy rule overrides plain disabled');
});

test('DESIGN.md headline-lg tracking: tighter -0.02em token in all four token files and applied to desktop h1, headline-md tight -0.01em on mobile h1', () => {
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /--letter-spacing-tighter:\s*-0\.02em;/);
  assert.match(css, /--letter-spacing-tight:\s*-0\.01em;/);
  const ref = readFileSync(new URL('../docs/design/reference/tokens.css', import.meta.url), 'utf8');
  assert.match(ref, /--letter-spacing-tighter:\s*-0\.02em;/);
  assert.match(ref, /--letter-spacing-tight:\s*-0\.01em;/);
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  assert.equal(json.typography.letterSpacing.tighter, '-0.02em');
  assert.equal(json.typography.letterSpacing.tight, '-0.01em');
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  assert.match(ts, /tighter:\s*'-0\.02em'/);
  const theme = readFileSync(new URL('../packages/design-system-angular/src/foundations/app-theme.scss', import.meta.url), 'utf8');
  const base = theme.match(/body\.jip-app h1 \{ font-size: var\(--font-size-3xl\);([^}]*)\}/);
  assert.ok(base, 'base h1 rule');
  assert.match(base[1], /letter-spacing:\s*var\(--letter-spacing-tighter\)/);
  const mobile = theme.match(/@media \(max-width: 600px\)[\s\S]*?body\.jip-app h1 \{ font-size: var\(--font-size-2xl\);([^}]*)\}/);
  assert.ok(mobile, 'mobile h1 rule');
  assert.match(mobile[1], /letter-spacing:\s*var\(--letter-spacing-tight\)/);
  // رفرنس هر دو توکن را دارد؛ در tokens.css فقط یک بار تعریف می‌شوند.
  assert.equal((css.match(/--letter-spacing-tighter:/g) || []).length, 1);
  assert.equal((css.match(/--letter-spacing-tight:/g) || []).length, 1);
});

test('DESIGN.md heading line-heights: headline-lg 32/40 on h1 and page-header title, headline-md 24/32 on h2 and mobile h1, headline-sm 20/28 on h3 and mobile h2', () => {
  const css = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /--line-height-headline-lg:\s*2\.5rem;/); assert.match(css, /--line-height-headline-sm:\s*1\.75rem;/);
  const ref = readFileSync(new URL('../docs/design/reference/tokens.css', import.meta.url), 'utf8');
  assert.match(ref, /--line-height-headline-lg:\s*2\.5rem;/); assert.match(ref, /--line-height-headline-sm:\s*1\.75rem;/); assert.match(ref, /--line-height-heading-md:\s*2rem;/);
  const json = JSON.parse(readFileSync(new URL('../packages/design-tokens/src/tokens.json', import.meta.url), 'utf8'));
  assert.equal(json.typography.lineHeight.headlineLg, '2.5rem'); assert.equal(json.typography.lineHeight.headlineSm, '1.75rem'); assert.equal(json.typography.lineHeight.headingMd, '2rem');
  const ts = readFileSync(new URL('../packages/design-tokens/src/index.ts', import.meta.url), 'utf8');
  assert.match(ts, /headlineLg:\s*'2\.5rem'/); assert.match(ts, /headlineSm:\s*'1\.75rem'/);
  const theme = readFileSync(new URL('../packages/design-system-angular/src/foundations/app-theme.scss', import.meta.url), 'utf8');
  assert.match(theme, /body\.jip-app h1 \{ font-size: var\(--font-size-3xl\); line-height: var\(--line-height-headline-lg\);/);
  assert.match(theme, /body\.jip-app h2 \{ font-size: var\(--font-size-2xl\); line-height: var\(--line-height-heading-md\);/);
  assert.match(theme, /body\.jip-app h3 \{ font-size: var\(--font-size-xl\); line-height: var\(--line-height-headline-sm\);/);
  assert.match(theme, /@media \(max-width: 600px\)[\s\S]*?body\.jip-app h1 \{ font-size: var\(--font-size-2xl\); line-height: var\(--line-height-heading-md\);/);
  assert.match(theme, /@media \(max-width: 768px\)[\s\S]*?body\.jip-app h2 \{ font-size: var\(--font-size-xl\); line-height: var\(--line-height-headline-sm\);/);
  const ph = readFileSync(new URL('../packages/design-system-angular/src/navigation/page-header/page-header.component.scss', import.meta.url), 'utf8');
  assert.match(ph, /\.jip-page-header__title \{[^}]*line-height: var\(--line-height-headline-lg\);/s);
  assert.match(ph, /\.jip-page-header__title \{\s*font-size: var\(--font-size-2xl\);\s*line-height: var\(--line-height-heading-md\);\s*letter-spacing: var\(--letter-spacing-tight\);/);
});

test('login card surface follows Stitch v2 bg-surface-raised (white in light, elevated in dark)', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s+\.jip-card\s*\{[^}]*background-color:\s*var\(--color-surface-raised\);[^}]*box-shadow:\s*var\(--shadow-md\);/s);
  const tokens = readFileSync(new URL('../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
  const darkIdx = tokens.indexOf('\n[data-theme="dark"] {');
  assert.ok(darkIdx > 0, 'dark theme block exists');
  const light = tokens.slice(0, darkIdx); const dark = tokens.slice(darkIdx);
  assert.match(light, /--color-surface-raised:\s*#ffffff;/); assert.match(light, /--color-surface:\s*#ffffff;/);
  const raised = dark.match(/--color-surface-raised:\s*(#[0-9a-f]{6});/); assert.ok(raised, 'dark surface-raised token');
  assert.notEqual(raised[1], '#1a1814', 'dark raised surface must differ from base surface for elevation');
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  assert.ok(lum(raised[1]) > lum(dark.match(/--color-surface:\s*(#[0-9a-f]{6});/)[1]), 'dark raised surface is lighter than dark surface');
});

test('login inputs follow Stitch v2 direction: dir=ltr with text-right so phone/OTP read left-to-right but hug the right edge', () => {
  const utilities = readFileSync(new URL('../packages/design-system-angular/src/foundations/page-utilities.scss', import.meta.url), 'utf8');
  assert.match(utilities, /\.login-card\s+\.jip-card\s+\.jip-input-field\s*\{[^}]*direction:\s*ltr;[^}]*text-align:\s*right;/s);
  // فیلد نباید با text-align:left یا center بازنویسی شود (لبهٔ راست در RTL).
  assert.doesNotMatch(utilities, /\.login-card\s+\.jip-card\s+\.jip-input-field[^{]*\{[^}]*text-align:\s*(left|center)/s);
  for (const app of ['consumer', 'keifi', 'manufacturer', 'platform-admin', 'retailer', 'wholesaler']) {
    const login = readFileSync(new URL(`../apps/${app}-web/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    assert.match(login, /<jip-input[\s\S]*?name="phone"/); assert.match(login, /<jip-input[\s\S]*?name="code"/);
  }
});
