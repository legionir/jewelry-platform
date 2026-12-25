// Responsive smoke check: pages must not overflow horizontally and the closed mobile
// drawer must stay off-canvas (no invisible overlay intercepting clicks).
// Usage: node tools/check-responsive.mjs   (requires built dist for retailer-web + platform-admin-web)
import { createServer } from 'node:http';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
function serve(app) {
  const dir = join(root, 'apps', app, 'dist', app, 'browser');
  return new Promise((res) => {
    const s = createServer((req, r) => {
      const p = decodeURIComponent((req.url || '/').split('?')[0]);
      let f = join(dir, p === '/' ? 'index.html' : p.slice(1));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, 'index.html');
      r.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' });
      createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}
const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: 'demo-user' })).toString('base64url'), 'sig'].join('.');
const iso = (d) => new Date(Date.now() + d * 86400000).toISOString();
const fixtures = (route) => {
  const p = new URL(route.request().url()).pathname;
  const j = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (/\/subscription$/.test(p)) return j({ id: 's', organizationId: 'org-demo', planId: 'p', status: 'trial', trialEndsAt: iso(2), graceEndsAt: null, currentPeriodStart: iso(-12), currentPeriodEnd: null, cancelAtPeriodEnd: false, priceRial: 49000000 });
  if (/\/billing\/revenue$/.test(p)) return j({ from: '2026-11-24', to: '2026-12-23', mrrRial: 480000000, arrRial: 5760000000, collectedRial: 412000000, outstandingRial: 68000000, overdueCount: 3, counts: { active: 34, trial: 5, pastDue: 2, grace: 4, suspended: 1, canceled: 3, expired: 6 } });
  return j({ items: [], data: [], total: 0 });
};

const targets = [
  { name: 'retailer-dashboard', app: 'retailer-web', path: '/dashboard', click: null },
  { name: 'admin-billing-reports', app: 'platform-admin-web', path: '/billing-reports', click: 'نمایش گزارش' },
];
const viewports = [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }];
function findChromiumFallback() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const candidates = [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}
let browser;
try {
  browser = await chromium.launch();
} catch (err) {
  const fallback = findChromiumFallback();
  if (!fallback) throw err;
  browser = await chromium.launch({ executablePath: fallback, args: ['--no-sandbox'] });
}
let failed = 0;
for (const t of targets) {
  const server = await serve(t.app);
  const port = server.address().port;
  for (const viewport of viewports) {
    const ctx = await browser.newContext({ viewport, locale: 'fa-IR' });
    const page = await ctx.newPage();
    await page.route('**/*', (r) => (['document', 'script', 'stylesheet'].includes(r.request().resourceType()) ? r.continue() : fixtures(r)));
    await page.addInitScript((tok) => {
      localStorage.setItem('jip.accessToken', tok);
      localStorage.setItem('jip.refreshToken', tok);
      localStorage.setItem('jip.orgId', 'org-demo');
      localStorage.setItem('jip.role', 'owner');
      localStorage.setItem('jip.platformKey', 'demo-key');
    }, token);
    await page.goto(`http://127.0.0.1:${port}${t.path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    if (t.click) {
      await page.getByRole('button', { name: t.click }).dispatchEvent('click');
      await page.waitForSelector('text=بازه گزارش', { timeout: 8000 }).catch(() => {});
    }
    const res = await page.evaluate(() => {
      const drawer = document.querySelector('aside.jip-sidebar--drawer');
      const dr = drawer?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        drawerVisible: dr ? dr.right > 0 && dr.left < window.innerWidth : false,
      };
    });
    const ok = res.scrollWidth <= res.innerWidth + 1 && !res.drawerVisible;
    if (!ok) failed++;
    if (!ok && process.argv.includes('--list')) {
      const list = await page.evaluate(() => [...document.querySelectorAll('body *')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && getComputedStyle(e).position !== 'fixed'; })
        .filter((e) => ![...e.children].some((c) => { const r = c.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }))
        .slice(0, 8)
        .map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName}.${String(e.className).slice(0, 40)} [l=${Math.round(r.left)} r=${Math.round(r.right)} w=${Math.round(r.width)}] "${e.textContent.trim().slice(0, 30)}"`; }));
      console.log(list.join('\n'));
    }
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${t.name} @${viewport.width}px scrollWidth=${res.scrollWidth} drawerVisible=${res.drawerVisible}`);
    await ctx.close();
  }
  server.close();
}
await browser.close();
if (failed > 0) {
  console.error(`${failed} responsive check(s) failed`);
  process.exit(1);
}
console.log('responsive check passed');
