import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { statSync } from 'node:fs';
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const f = join(dir, n);
  return statSync(f).isDirectory() ? walk(f) : [f];
});
import {
  BASELINE_PATH,
  checkAgainstBaseline,
  readBaseline,
  scanPageStyleBlocks,
  scanRawFormControls,
  scanRawTables,
} from './check-ds-adoption.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const themeSources = () => ['app-theme.scss', 'page-utilities.scss']
  .map((f) => readFileSync(join(REPO, 'packages/design-system-angular/src/foundations', f), 'utf8'))
  .join('\n');

function fixture(tables) {
  const dir = mkdtempSync(join(tmpdir(), 'ds-adoption-'));
  mkdirSync(join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'apps/retailer-web/src/app/pages/catalog'), { recursive: true });
  for (const [name, body] of Object.entries(tables)) {
    writeFileSync(join(dir, 'apps/retailer-web/src/app/pages/catalog', name), body);
  }
  return dir;
}

test('current repository matches the pinned DS adoption baseline (zero raw tables)', () => {
  const baseline = readBaseline(REPO).rawTables;
  assert.deepEqual(baseline, {}, 'all pages migrated: baseline must stay empty');
  assert.deepEqual(scanRawTables(REPO), {}, 'no page may reintroduce a raw <table>');
  assert.deepEqual(checkAgainstBaseline(scanRawTables(REPO), baseline), []);
});

test('a new raw <table> in an unlisted page is rejected', () => {
  const dir = fixture({ 'new-page.component.ts': '<table class="tbl"><tr><td>x</td></tr></table>' });
  const problems = checkAgainstBaseline(scanRawTables(dir), {});
  assert.equal(problems.length, 1);
  assert.match(problems[0], /new raw <table>.*new-page/);
  rmSync(dir, { recursive: true, force: true });
});

test('an extra raw <table> in a listed page is rejected', () => {
  const dir = fixture({ 'catalog.component.ts': '<table></table><table></table>' });
  const problems = checkAgainstBaseline(scanRawTables(dir), { 'apps/retailer-web/src/app/pages/catalog/catalog.component.ts': 1 });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /increased.*1 → 2/);
  rmSync(dir, { recursive: true, force: true });
});

test('migrating a table off the raw list passes only when the baseline is lowered too', () => {
  const dir = fixture({ 'catalog.component.ts': '<jip-table></jip-table>' });
  const key = 'apps/retailer-web/src/app/pages/catalog/catalog.component.ts';
  assert.deepEqual(checkAgainstBaseline(scanRawTables(dir), {}), []);
  const stale = checkAgainstBaseline(scanRawTables(dir), { [key]: 1 });
  assert.equal(stale.length, 1);
  assert.match(stale[0], /stale baseline.*lower it/);
  rmSync(dir, { recursive: true, force: true });
});

test('the gate reads the baseline from tools/ds-adoption-baseline.json', () => {
  const dir = fixture({ 'catalog.component.ts': '<table></table>' });
  mkdirSync(join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, BASELINE_PATH), JSON.stringify({ rawTables: { 'apps/retailer-web/src/app/pages/catalog/catalog.component.ts': 1 } }));
  assert.equal(readBaseline(dir).rawTables['apps/retailer-web/src/app/pages/catalog/catalog.component.ts'], 1);
  rmSync(dir, { recursive: true, force: true });
});

test('current repository pins the remaining raw form controls and page style blocks as a shrinking baseline', () => {
  const baseline = readBaseline(REPO);
  const controls = scanRawFormControls(REPO);
  const styles = scanPageStyleBlocks(REPO);
  for (const file of Object.keys(baseline.rawFormControls)) {
    assert.ok(controls[file] <= baseline.rawFormControls[file], `raw form controls regressed in ${file}`);
  }
  for (const file of Object.keys(baseline.pageStyleBlocks)) {
    assert.ok((styles[file] ?? 0) <= baseline.pageStyleBlocks[file], `page style block regressed in ${file}`);
  }
  assert.deepEqual(checkAgainstBaseline(controls, baseline.rawFormControls), []);
  assert.deepEqual(checkAgainstBaseline(styles, baseline.pageStyleBlocks), []);
  assert.equal(controls['apps/keifi-web/src/app/pages/trades/trades.component.ts'], undefined, 'keifi trades migrated to DS controls');
  assert.equal(controls['apps/retailer-web/src/app/pages/login/login.component.ts'], undefined, 'login pages migrated to jip-input');
  assert.deepEqual(
    Object.keys(controls).filter((file) => file.startsWith('apps/retailer-web/')),
    [],
    'retailer-web pages (including products, POS, refunds, repairs, custom orders, purchases) migrated to DS controls',
  );
  assert.deepEqual(
    Object.keys(controls).filter((file) => file.startsWith('apps/wholesaler-web/')),
    [],
    'wholesaler-web pages (RFQs, quotations, sales orders, purchase orders, shipments) migrated to DS controls',
  );
  assert.deepEqual(
    Object.keys(controls).filter((file) => file.startsWith('apps/platform-admin-web/')),
    [],
    'platform-admin-web pages (audit, billing reports, invoices, plans, providers, subscriptions, support, tenants) migrated to DS controls',
  );
});

test('DS button exposes an active/toggle state announced via aria-pressed', () => {
  const dir = join(REPO, 'packages/design-system-angular/src/primitives/button');
  const ts = readFileSync(join(dir, 'button.component.ts'), 'utf8');
  const html = readFileSync(join(dir, 'button.component.html'), 'utf8');
  const scss = readFileSync(join(dir, 'button.component.scss'), 'utf8');
  assert.match(ts, /readonly active = input\(false\)/, 'jip-button must accept an active input');
  assert.match(html, /\[class\.jip-button--active\]="active\(\)"/, 'jip-button must apply the active class');
  assert.match(html, /\[attr\.aria-pressed\]="active\(\) \? 'true' : null"/, 'jip-button must announce the pressed state');
  assert.match(scss, /&--active \{[\s\S]*var\(--color-primary-soft\)/, 'active state must use design tokens');
});

test('a new raw native form control in a migrated page is rejected', () => {
  const dir = fixture({ 'form.component.ts': '<input name="x" /><select></select><button>ثبت</button>' });
  const controls = scanRawFormControls(dir);
  assert.equal(controls['apps/retailer-web/src/app/pages/catalog/form.component.ts'], 3);
  const problems = checkAgainstBaseline(controls, {}, 'form control');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /new raw form control.*form\.component\.ts \(3\)/);
  rmSync(dir, { recursive: true, force: true });
  const migrated = fixture({ 'form.component.ts': '<jip-input></jip-input>' });
  assert.deepEqual(scanRawFormControls(migrated), {});
  const lowered = checkAgainstBaseline(scanRawFormControls(migrated), {
    'apps/retailer-web/src/app/pages/catalog/form.component.ts': 3,
  });
  assert.match(lowered[0], /stale baseline.*lower it/);
  rmSync(migrated, { recursive: true, force: true });
});

test('page-level style blocks are detected in both styles: and styleUrls: forms', () => {
  const dir = fixture({
    'inline.component.ts': "@Component({ styles: `.x { color: red; }` }) export class A {}",
    'external.component.ts': "@Component({ styleUrls: ['./external.component.scss'] }) export class B {}",
    'clean.component.ts': '@Component({ template: `<section></section>` }) export class C {}',
  });
  assert.deepEqual(scanPageStyleBlocks(dir), {
    'apps/retailer-web/src/app/pages/catalog/external.component.ts': 1,
    'apps/retailer-web/src/app/pages/catalog/inline.component.ts': 1,
  });
  rmSync(dir, { recursive: true, force: true });
});

test('DS input forwards inputmode/maxlength and DS select reflects bound value in its options', () => {
  const ds = join(REPO, 'packages/design-system-angular/src/inputs');
  const inputHtml = readFileSync(join(ds, 'input/input.component.html'), 'utf8');
  assert.match(inputHtml, /\[attr\.inputmode\]="inputmode\(\) \|\| null"/, 'jip-input must forward inputmode hints');
  assert.match(inputHtml, /\[attr\.maxlength\]="maxlength\(\) \?\? null"/, 'jip-input must forward maxlength');
  const inputTs = readFileSync(join(ds, 'input/input.component.ts'), 'utf8');
  assert.match(inputTs, /'tel'/, 'jip-input must accept type="tel" for phone login');
  const selectHtml = readFileSync(join(ds, 'select/select.component.html'), 'utf8');
  assert.match(selectHtml, /\[value\]="value\(\)"/, 'jip-select must bind the select value');
  assert.match(selectHtml, /opt\.value === value\(\)/, 'jip-select must mark the matching option selected');
});

test('migrated wholesaler dialogs and per-row selects drive DS controls from signals', () => {
  const read = (rel) => readFileSync(join(REPO, rel), 'utf8');
  const shipments = read('apps/wholesaler-web/src/app/pages/shipments/shipments.component.ts');
  assert.match(shipments, /\[value\]="rowStatus\(x\.id\)" \(valueChange\)="setRowStatus\(x\.id, \$event\)"/, 'per-row shipment status select must be a bound DS select');
  assert.match(shipments, /askTransition\(x\.id, rowStatus\(x\.id\)\)/, 'applying a transition must read the per-row signal');
  assert.match(shipments, /jip-select label="وضعیت"/, 'shipment status select must be rendered by jip-select');
  const quotations = read('apps/wholesaler-web/src/app/pages/quotations/quotations.component.ts');
  assert.match(quotations, /this\.rfqId\.set\(rfqs\[0\]\.id\)/, 'quotation form must preselect the first RFQ once loaded');
  const purchaseOrders = read('apps/wholesaler-web/src/app/pages/purchase-orders/purchase-orders.component.ts');
  assert.match(purchaseOrders, /\(clicked\)="askReceipt\(receiptLine\(\), receiptQty\(\), receiptPrice\(\)\)"/, 'partial receipt must read signal values');
  const rfqs = read('apps/wholesaler-web/src/app/pages/rfqs/rfqs.component.ts');
  assert.match(rfqs, /addLineDraft\(\): void/, 'RFQ line draft must clear its signals after adding');
});

test('DS input accepts type="date" for date-range filters; admin pages use DS date inputs and signal drafts', () => {
  const ds = join(REPO, 'packages/design-system-angular/src/inputs');
  const inputTs = readFileSync(join(ds, 'input/input.component.ts'), 'utf8');
  assert.match(inputTs, /\| 'date'/, 'jip-input InputType must accept date');
  const read = (rel) => readFileSync(join(REPO, rel), 'utf8');
  const billing = read('apps/platform-admin-web/src/app/pages/billing-reports/billing-reports.component.html');
  assert.match(billing, /<jip-input label="از تاریخ" type="date" name="from" \[value\]="from\(\)" \(valueChange\)="setFrom\(\$event\)"/, 'billing report from-date must be a DS date input bound to its signal');
  const providers = read('apps/platform-admin-web/src/app/pages/providers/providers.component.ts');
  assert.match(providers, /\[value\]="rowStatus\(p\.kind\)" \(valueChange\)="setRowStatus\(p\.kind, \$event\)"/, 'provider status must be a per-row DS select bound to signals');
  const support = read('apps/platform-admin-web/src/app/pages/support/support.component.ts');
  assert.doesNotMatch(support, /#noteInput|#res\b/, 'support ticket drafts must not rely on template refs');
  assert.match(support, /\(clicked\)="note\(t\.id, noteDraft\(t\.id\)\)"/, 'support note action must read the per-ticket draft signal');
  const subs = read('apps/platform-admin-web/src/app/pages/subscriptions/subscriptions-list.component.ts');
  assert.match(subs, /<jip-checkbox label="شروع آزمایشی" name="trial" \[checked\]="trial\(\)" \(checkedChange\)="trial\.set\(\$event\)"/, 'trial checkbox must be the DS checkbox bound to the trial signal');
  const planForm = read('apps/platform-admin-web/src/app/pages/plans/plan-form.component.html');
  assert.doesNotMatch(planForm, /<button\b/, 'plan form cancel button must use jip-button');
});

test('consumer-web and manufacturer-web pages use DS controls with signal drafts; DS button forwards ariaLabel', () => {
  const read = (rel) => readFileSync(join(REPO, rel), 'utf8');
  assert.deepEqual(
    Object.keys(scanRawFormControls(join(REPO))),
    [],
    'no raw <input>/<select>/<button> remains in any page template across all apps',
  );
  const btn = read('packages/design-system-angular/src/primitives/button/button.component.html');
  assert.match(btn, /\[attr\.aria-label\]="ariaLabel\(\) \|\| null"/, 'jip-button must forward ariaLabel to the native button');
  const detail = read('apps/consumer-web/src/app/pages/catalog/product-detail-page.component.html');
  assert.match(detail, /\[ariaLabel\]="'نمایش تصویر ' \+ \(i \+ 1\)"/, 'thumbnail buttons must expose an accessible label through jip-button');
  assert.match(detail, /\[active\]="i === selectedImage\(\)"/, 'selected thumbnail must use the DS active state');
  const inquiry = read('apps/consumer-web/src/app/pages/inquiry/inquiry.component.ts');
  assert.doesNotMatch(inquiry, /#ans\b/, 'inquiry answer draft must not rely on a template ref');
  assert.match(inquiry, /\(clicked\)="answer\(t\.id, answerDraft\(t\.id\)\)"/, 'inquiry answer action must read the per-inquiry signal');
  assert.match(inquiry, /<jip-textarea label="متن استعلام"/, 'inquiry message must use jip-textarea');
  const ticket = read('apps/manufacturer-web/src/app/pages/job-tickets/job-ticket-detail.component.ts');
  assert.match(ticket, /returnMaterial\(t\.id, lineId, quantity\)/, 'material return must submit the per-line quantity draft');
  const wo = read('apps/manufacturer-web/src/app/pages/work-orders/work-order-detail.component.html');
  assert.match(wo, /\[options\]="karigarOptions\(\)"\s*\n?\s*\[value\]="assignKarigarId\(\)"/, 'work-order karigar assignment must be a bound DS select');
});

test('migrated pages rely on shared DS utilities: login shell, chips, photo panel and modal helpers', () => {
  const theme = themeSources();
  for (const sel of ['.login-wrap', '.login-card', '.login-wrap form', '.chips', '.chip', '.photos-panel', '.gallery figure', '.gallery img', '.modal-field', '.modal-actions', '.modal-grid']) {
    assert.ok(theme.includes(`body.jip-app ${sel}`), `shared utility ${sel} must live in app-theme.scss`);
  }
  const styles = scanPageStyleBlocks(REPO);
  const baseline = readBaseline(REPO);
  for (const file of [
    'apps/consumer-web/src/app/pages/login/login.component.ts',
    'apps/keifi-web/src/app/pages/login/login.component.ts',
    'apps/manufacturer-web/src/app/pages/login/login.component.ts',
    'apps/platform-admin-web/src/app/pages/login/login.component.ts',
    'apps/retailer-web/src/app/pages/login/login.component.ts',
    'apps/wholesaler-web/src/app/pages/login/login.component.ts',
    'apps/consumer-web/src/app/pages/sellers/seller-detail.component.ts',
    'apps/platform-admin-web/src/app/pages/tenants/tenants.component.ts',
    'apps/retailer-web/src/app/pages/products/brands-categories.component.ts',
    'apps/retailer-web/src/app/pages/products/products-list.component.ts',
    'apps/wholesaler-web/src/app/pages/purchase-orders/purchase-orders.component.ts',
    'apps/keifi-web/src/app/pages/repairs/repairs.component.ts',
    'apps/keifi-web/src/app/pages/trades/trades.component.ts',
    'apps/wholesaler-web/src/app/pages/shipments/shipments.component.ts',
    'apps/wholesaler-web/src/app/pages/rfqs/rfqs.component.ts',
  ]) {
    assert.equal(styles[file], undefined, `${file} must have no page-level style block`);
    assert.equal(baseline.pageStyleBlocks[file], undefined, `${file} must be removed from the pinned baseline`);
  }
  assert.deepEqual(checkAgainstBaseline(styles, baseline.pageStyleBlocks), []);
});

test('no page-level style blocks remain: page layout utilities live in the DS theme', () => {
  assert.deepEqual(scanPageStyleBlocks(REPO), {});
  const baseline = readBaseline(REPO);
  assert.deepEqual(baseline.pageStyleBlocks, {});
  const theme = themeSources();
  for (const sel of ['.details', '.details dt', '.details dd', '.subtitle', '.filters', '.form {', '.thumb', '.pager', '.order-card', '.reports-filter', '.reports-grid', '.kpi-value']) {
    assert.ok(theme.includes(`body.jip-app ${sel}`), `page utility ${sel} must live in app-theme.scss`);
  }
  const pages = [
    'apps/consumer-web/src/app/pages/catalog/catalog-page.component.ts',
    'apps/consumer-web/src/app/pages/catalog/product-detail-page.component.ts',
    'apps/consumer-web/src/app/pages/orders/orders-page.component.ts',
    'apps/manufacturer-web/src/app/pages/job-tickets/job-ticket-detail.component.ts',
    'apps/manufacturer-web/src/app/pages/work-orders/work-order-detail.component.ts',
    'apps/platform-admin-web/src/app/pages/billing-reports/billing-reports.component.ts',
    'apps/retailer-web/src/app/pages/products/product-detail.component.ts',
  ];
  for (const file of pages) {
    const src = readFileSync(join(REPO, file), 'utf8');
    assert.ok(!/styleUrl|[^a-z]styles\s*:/.test(src), `${file} must not declare page styles`);
    assert.ok(!src.includes('.scss'), `${file} must not reference a page stylesheet`);
  }
});

test('loading state is a DS component (jip-loading-state) and the legacy state-loading wrapper is gone', () => {
  const comp = readFileSync(join(REPO, 'packages/design-system-angular/src/feedback/loading-state/loading-state.component.ts'), 'utf8');
  assert.match(comp, /selector: 'jip-loading-state'/);
  assert.match(comp, /label = input<string>/);
  const html = readFileSync(join(REPO, 'packages/design-system-angular/src/feedback/loading-state/loading-state.component.html'), 'utf8');
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /<jip-spinner \[label\]="label\(\)"/);
  assert.ok(readFileSync(join(REPO, 'packages/design-system-angular/src/index.ts'), 'utf8').includes('LoadingStateComponent'));
  const pages = [];
  for (const app of readdirSync(join(REPO, 'apps'))) {
    const dir = join(REPO, 'apps', app, 'src', 'app', 'pages');
    if (existsSync(dir)) pages.push(...walk(dir));
  }
  for (const f of pages) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!src.includes('state-loading'), `${f} must use jip-loading-state instead of the state-loading wrapper`);
  }
  assert.ok(!themeSources().includes('.state-loading'), 'bridge rule .state-loading must be removed from the DS theme');
  assert.ok(!readFileSync(join(REPO, 'apps/wholesaler-web/src/app/pages/shipments/shipments.component.ts'), 'utf8').includes('SpinnerComponent'));
  assert.ok(readFileSync(join(REPO, 'apps/wholesaler-web/src/app/pages/shipments/shipments.component.ts'), 'utf8').includes('LoadingStateComponent'));
  assert.match(readFileSync(join(REPO, 'apps/keifi-web/src/app/pages/trades/trades.component.ts'), 'utf8'), /<jip-loading-state label="در حال بارگذاری تصاویر…" size="sm"><\/jip-loading-state>/);
});

test('pages have no leftover stylesheets or legacy button classes; anchor actions use jip-button', () => {
  for (const app of readdirSync(join(REPO, 'apps'))) {
    const dir = join(REPO, 'apps', app, 'src', 'app', 'pages');
    if (!existsSync(dir)) continue;
    for (const f of walk(dir)) {
      if (f.endsWith('.scss')) assert.fail(`${f} is an orphan page stylesheet`);
      if (!f.endsWith('.ts')) continue;
      const src = readFileSync(f, 'utf8');
      assert.ok(!/class="[^"]*\bbtn-(primary|outline)\b/.test(src), `${f} still uses raw btn-primary/btn-outline classes`);
    }
  }
  const brands = readFileSync(join(REPO, 'apps/retailer-web/src/app/pages/products/brands-categories.component.ts'), 'utf8');
  assert.ok(brands.includes('<jip-button variant="secondary" routerLink="/products">بازگشت به محصولات</jip-button>'));
  assert.ok(brands.includes('<jip-button variant="primary" routerLink="/products/new">ثبت محصول جدید</jip-button>'));
  const list = readFileSync(join(REPO, 'apps/retailer-web/src/app/pages/products/products-list.component.ts'), 'utf8');
  assert.ok(list.includes('<jip-button variant="primary" routerLink="/products/new">ثبت محصول جدید</jip-button>'));
});

test('form field groups use the DS jip-form-row component; the legacy form-row bridge class is gone', () => {
  const comp = readFileSync(join(REPO, 'packages/design-system-angular/src/primitives/form-row/form-row.component.ts'), 'utf8');
  assert.match(comp, /selector: 'jip-form-row'/);
  const html = readFileSync(join(REPO, 'packages/design-system-angular/src/primitives/form-row/form-row.component.html'), 'utf8');
  assert.ok(html.includes('<ng-content>'));
  const scss = readFileSync(join(REPO, 'packages/design-system-angular/src/primitives/form-row/form-row.component.scss'), 'utf8');
  assert.match(scss, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 180px\), 1fr\)\)/);
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(scss), 'form-row must not hardcode colors');
  assert.ok(readFileSync(join(REPO, 'packages/design-system-angular/src/index.ts'), 'utf8').includes('FormRowComponent'));
  let groups = 0;
  for (const app of readdirSync(join(REPO, 'apps'))) {
    const dir = join(REPO, 'apps', app, 'src', 'app');
    if (!existsSync(dir)) continue;
    for (const f of walk(dir)) {
      if (!f.endsWith('.ts') && !f.endsWith('.html')) continue;
      const src = readFileSync(f, 'utf8');
      assert.ok(!/class="[^"]*\bform-row\b/.test(src), `${f} still uses the form-row div`);
      groups += (src.match(/<jip-form-row>/g) || []).length;
    }
  }
  assert.equal(groups, 69);
  assert.ok(!themeSources().includes('.form-row'), 'bridge rule .form-row must be removed from the DS theme');
  const repairs = readFileSync(join(REPO, 'apps/retailer-web/src/app/pages/repairs/repairs.component.ts'), 'utf8');
  assert.match(repairs, /<jip-form-row>[\s\S]*?<jip-input label="عنوان"[\s\S]*?<\/jip-form-row>/);
  assert.ok(repairs.includes('FormRowComponent'));
});
