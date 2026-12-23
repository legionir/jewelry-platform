// Captures UI evidence screenshots (subscription banner + admin revenue page) from the built apps.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, mkdirSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const outDir = resolve(root, 'docs/audit/screenshots');
mkdirSync(outDir, { recursive: true });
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
const iso = (days) => new Date(Date.now() + days * 86400000).toISOString();
const isoDate = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

const subscription = { id: 'sub-demo', organizationId: 'org-demo', planId: 'plan-pro', status: 'trial', trialEndsAt: iso(2), graceEndsAt: null, currentPeriodStart: iso(-12), currentPeriodEnd: null, cancelAtPeriodEnd: false, priceRial: 49000000 };
const invoices = [{ id: 'inv-demo', organizationId: 'org-demo', number: 'JIP-1405-0042', amountRial: 49000000, status: 'issued', issuedAt: iso(-1), dueAt: iso(6), paidAt: null }];
const revenue = { from: isoDate(-29), to: isoDate(0), mrrRial: 480000000, arrRial: 5760000000, collectedRial: 412000000, outstandingRial: 68000000, overdueCount: 3, counts: { active: 34, trial: 5, pastDue: 2, grace: 4, suspended: 1, canceled: 3, expired: 6 } };

async function apiFixtures(route) {
  const u = new URL(route.request().url());
  const p = u.pathname;
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
  if (/\/organizations\/[^/]+\/subscription$/.test(p)) return json(subscription);
  if (/\/invoices$/.test(p)) return json(invoices);
  if (/\/billing\/revenue$/.test(p)) return json(revenue);
  if (/\/auth\/me$/.test(p)) return json({ userId: 'demo-user', phone: '09120000000' });
  if (/\/me\/memberships$/.test(p)) return json([{ organizationId: 'org-demo', role: 'owner', status: 'active' }]);
  return json({ items: [], data: [], total: 0 });
}

const browser = await chromium.launch();
const results = [];
async function shot(name, app, path, storage, viewport, after) {
  const server = await serve(app);
  const port = server.address().port;
  const ctx = await browser.newContext({ viewport, locale: 'fa-IR', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const req = route.request();
    if (req.resourceType() === 'fetch' || req.resourceType() === 'xhr' || new URL(req.url()).pathname.includes('/api/')) return apiFixtures(route);
    return route.continue();
  });
  await page.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, storage);
  await page.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  if (after) await after(page);
  const file = join(outDir, name);
  await page.screenshot({ path: file, fullPage: false });
  results.push({ name, url: page.url(), text: (await page.locator('body').innerText()).slice(0, 1200).replace(/\n+/g, ' | ') });
  await ctx.close();
  server.close();
}

const retailerStorage = { 'jip.accessToken': token, 'jip.refreshToken': token, 'jip.orgId': 'org-demo', 'jip.role': 'owner' };
const adminStorage = { 'jip.accessToken': token, 'jip.refreshToken': token, 'jip.orgId': 'org-demo', 'jip.role': 'owner', 'jip.platformKey': 'demo-platform-key' };
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

await shot('retailer-subscription-banner-desktop.png', 'retailer-web', '/dashboard', retailerStorage, desktop);
await shot('retailer-subscription-banner-mobile.png', 'retailer-web', '/dashboard', retailerStorage, mobile);
await shot('platform-admin-billing-revenue-desktop.png', 'platform-admin-web', '/billing-reports', adminStorage, desktop, async (page) => {
  await page.getByRole('button', { name: 'نمایش گزارش' }).dispatchEvent('click').catch(() => {});
  await page.waitForSelector('text=بازه گزارش', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
});
await shot('platform-admin-billing-revenue-mobile.png', 'platform-admin-web', '/billing-reports', adminStorage, mobile, async (page) => {
  await page.getByRole('button', { name: 'نمایش گزارش' }).dispatchEvent('click').catch(() => {});
  await page.waitForSelector('text=بازه گزارش', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
});

await browser.close();
console.log(JSON.stringify(results, null, 2));
