import { createServer } from 'node:http';
import { existsSync, statSync, createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const root = process.argv[2];
const shots = process.argv.includes('--shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json' };
function serve(app) {
  const dir = join(root, 'apps', app, 'dist', app, 'browser');
  return new Promise((res) => {
    const s = createServer((req, r) => {
      const p = decodeURIComponent((req.url || '/').split('?')[0]);
      let f = join(dir, p === '/' ? 'index.html' : p.slice(1));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, 'index.html');
      r.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream' });
      createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}
const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: 'demo-user', phone: '09120000000', exp: 2000000000 })).toString('base64url'), 'sig'].join('.');
const iso = (d) => new Date(Date.now() + d * 86400000).toISOString();
const sub = { id: 'sub-demo', organizationId: 'org-demo', planId: 'plan-pro', status: 'trial', trialEndsAt: iso(2), graceEndsAt: null, currentPeriodStart: iso(-12), currentPeriodEnd: null, cancelAtPeriodEnd: false, priceRial: 49000000 };
const invoice = { id: 'inv-demo', organizationId: 'org-demo', number: 'JIP-1405-0042', amountRial: 49000000, status: 'issued', issuedAt: iso(-1), dueAt: iso(6), paidAt: null };
const revenue = { from: iso(-29).slice(0,10), to: iso(0).slice(0,10), mrrRial: 480000000, arrRial: 5760000000, collectedRial: 412000000, outstandingRial: 68000000, overdueCount: 3, counts: { active: 34, trial: 5, pastDue: 2, grace: 4, suspended: 1, canceled: 3, expired: 6 } };

const LIST = (p) => /(\/(orders|catalog|products|sellers|favorites|rfqs|quotations|purchase-orders|sales-orders|shipments|trades|trade-templates|repairs|pos|refunds|custom-orders|purchases|finance|billing-reports|plans|subscriptions|invoices|tenants|users|support|providers|audit|production-orders|work-orders|job-tickets|karigars|memberships|notifications|payments|tickets))$/i.test(p);

const seenLog = [];
async function api(route) { seenLog.push(new URL(route.request().url()).pathname + new URL(route.request().url()).search);
  const u = new URL(route.request().url());
  const p = u.pathname.replace(/^\/api/, '');
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
  if (p === '/auth/me') return json({ userId: 'demo-user', phone: '09120000000' });
  if (p === '/me/memberships') return json({ data: [{ organizationId: 'org-demo', role: 'owner', status: 'active' }] });
  if (/\/subscription$/.test(p)) return json(sub);
  if (/\/invoices$/.test(p) && p.split('/').filter(Boolean).length === 1) return json({ items: [invoice], total: 1 });
  if (/\/invoices\/[^/]+$/.test(p)) return json(invoice);
  if (/\/billing\/revenue$/.test(p)) return json(revenue);
  if (/(^|\/)dashboard|summary|stats|kpis/i.test(p)) return json({});
  return json({ items: [], data: [], total: 0, hasMore: false });
}

// [app, path, name, auth]
const roles = { 'retailer-web': 'owner', 'wholesaler-web': 'owner', 'consumer-web': 'customer', 'keifi-web': 'owner', 'manufacturer-web': 'owner', 'platform-admin-web': 'platform_admin' };
const routes = {
  'retailer-web': ['/login', '/dashboard', '/pos', '/refunds', '/repairs', '/custom-orders', '/purchases', '/catalog', '/products', '/products/new', '/products/brands', '/products/sku-1', '/finance'],
  'wholesaler-web': ['/login', '/dashboard', '/rfqs', '/quotations', '/purchase-orders', '/sales-orders', '/shipments'],
  'consumer-web': ['/login', '/dashboard', '/orders', '/catalog', '/catalog/sku-1', '/sellers', '/sellers/org-demo', '/inquiry', '/favorites'],
  'keifi-web': ['/login', '/dashboard', '/trade-templates', '/trades', '/pos', '/repairs'],
  'manufacturer-web': ['/login', '/dashboard', '/production-orders', '/production-orders/new', '/production-orders/po-1', '/work-orders', '/work-orders/wo-1', '/job-tickets', '/job-tickets/jt-1', '/karigars', '/karigars/new', '/karigars/k-1'],
  'platform-admin-web': ['/login', '/dashboard', '/plans', '/plans/new', '/plans/p-1/edit', '/subscriptions', '/subscriptions/s-1', '/invoices', '/billing-reports', '/tenants', '/support', '/providers', '/audit'],
};

const browser = await chromium.launch();
const out = [];
for (const [app, paths] of Object.entries(routes)) {
  const server = await serve(app);
  const port = server.address().port;
  for (const path of paths) {
    for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'fa-IR' });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
      await page.route('**/*', (r) => {
        const req = r.request();
        if (['fetch', 'xhr'].includes(req.resourceType()) || new URL(req.url()).pathname.startsWith('/api')) return api(r);
        return r.continue();
      });
      const auth = { 'jip.accessToken': token, 'jip.refreshToken': token, 'jip.orgId': 'org-demo', 'jip.role': roles[app], 'jip.platformKey': 'demo-key' };
      await page.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, path === '/login' ? {} : auth);
      await page.addInitScript(() => localStorage.clear());
      if (path !== '/login') await page.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, auth);
      await page.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(900);
      const info = await page.evaluate(() => {
        const vw = window.innerWidth;
        const over = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && r.right > vw + 1.5; }).filter((e) => ![...e.children].some((c) => { const r = c.getBoundingClientRect(); return r.right > vw + 1.5; }));
        const drawer = document.querySelector('aside.jip-sidebar--drawer');
        const dr = drawer?.getBoundingClientRect();
        const drawerVisible = dr ? dr.right > 0 && dr.left < vw : false;
        const nameless = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') return false;
          if (e.matches('input, select, textarea')) return !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label'));
          const name = (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim(); return !name; });
        const busy = [...document.querySelectorAll('[aria-busy="true"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length;
        const smallTargets = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false; return r.height < 28 || r.width < 24; }).map((e) => `${e.tagName}:${(e.textContent || e.getAttribute('aria-label') || e.id || '').trim().slice(0, 18)}`).slice(0, 6);
        return {
          url: location.pathname, title: document.title, textLen: document.body.innerText.trim().length,
          h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40) || null,
          scrollW: document.documentElement.scrollWidth, vw, drawerVisible, busy,
          overflow: over.slice(0, 6).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)} r=${Math.round(e.getBoundingClientRect().right)} "${(e.textContent || '').trim().slice(0, 24)}"`),
          nameless: nameless.length, namelessSample: nameless.slice(0, 4).map((e) => `${e.tagName}:${String(e.className).slice(0, 30)}`),
          smallTargets,
        };
      });
      if (shots) {
        const dir = join(root, 'docs/audit/ui-screenshots', app, vp.name);
        mkdirSync(dir, { recursive: true });
        const file = join(dir, (path === '/' ? 'home' : path.replace(/^\/+/, '').replace(/[/:]/g, '-').replace(/[^a-z0-9-]/gi, '')) + '.png');
        await page.screenshot({ path: file, fullPage: false });
        info.shot = file.replace(root + '/', '');
      }
      const problems = [];
      if (info.scrollW > info.vw + 1) problems.push(`overflow ${info.scrollW}>${info.vw}`);
      if (info.drawerVisible) problems.push('drawerVisible');
      if (info.textLen < 15) problems.push('blank');
      if (errors.length) problems.push('errors:' + [...new Set(errors)].slice(0, 2).join('; ').slice(0, 160));
      if (info.nameless) problems.push(`nameless=${info.nameless} ${info.namelessSample.join(',')}`);
      if (path === '/login') info.busy = 0;
      if (info.busy) problems.push('busy=' + info.busy);
      out.push({ app, path, vp: vp.name, ...info, problems });
      console.log(`PATHS ${app} ${vp.name} ${path} :: ${[...new Set(seenLog.splice(0))].join(' , ')}`); console.log(`${problems.length ? 'FAIL' : 'ok  '} ${app} ${vp.name} ${path} [${info.url}] len=${info.textLen} h1=${info.h1 || '-'}${problems.length ? ' :: ' + problems.join(' | ') : ''}${info.overflow.length ? ' :: ' + info.overflow.join(' | ') : ''}${info.smallTargets.length ? ' :: small: ' + info.smallTargets.join(',') : ''}`);
      await ctx.close();
    }
  }
  server.close();
}
await browser.close();
writeFileSync(join(root, 'docs/audit/ui-screenshots/.sweep.json'), JSON.stringify(out, null, 1));
console.log('total', out.length, 'failed', out.filter((o) => o.problems.length).length);
