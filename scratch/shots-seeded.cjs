const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
console.log('SEEDSHOTS-V3 starting');
const MFR = '11111111-1111-4111-8111-111111111111';
const RTL = '22222222-2222-4222-8222-222222222222';
const WSL = '33333333-3333-4333-8333-333333333333';
const KFI = '66666666-6666-4666-8666-666666666666';
const PLT = '55555555-5555-4555-8555-555555555555';
const ACT = '77777777-7777-4777-8777-777777777777';
const APPS = [
  { name: 'manufacturer', dir: 'apps/manufacturer-web/dist/manufacturer-web/browser', port: 8221, ls: { 'jip.orgId': MFR, 'jip.actorId': ACT }, shots: [['dashboard','/dashboard?role=owner'],['production-orders','/production-orders?role=owner'],['karigars','/karigars?role=owner']] },
  { name: 'retailer', dir: 'apps/retailer-web/dist/retailer-web/browser', port: 8222, ls: { 'jip.orgId': RTL, 'jip.actorId': ACT }, shots: [['dashboard','/dashboard?role=owner'],['pos','/pos?role=owner'],['catalog','/catalog?role=owner']] },
  { name: 'wholesaler', dir: 'apps/wholesaler-web/dist/wholesaler-web/browser', port: 8223, ls: { 'jip.orgId': WSL, 'jip.actorId': ACT }, shots: [['dashboard','/dashboard?role=owner'],['rfqs','/rfqs?role=owner'],['sales-orders','/sales-orders?role=owner']] },
  { name: 'keifi', dir: 'apps/keifi-web/dist/keifi-web/browser', port: 8224, ls: { 'jip.orgId': KFI, 'jip.userId': ACT }, shots: [['dashboard','/dashboard?role=owner'],['trades','/trades?role=owner'],['pos','/pos?role=owner']] },
  { name: 'consumer', dir: 'apps/consumer-web/dist/consumer-web/browser', port: 8225, ls: { 'jip.consumerKey': 'guest-demo' }, shots: [['catalog','/catalog'],['sellers','/sellers'],['dashboard','/dashboard']] },
  { name: 'admin', dir: 'apps/platform-admin-web/dist/platform-admin-web/browser', port: 8226, ls: { 'jip.platformKey': 'dev-platform-key', 'jip.platformOrgId': PLT }, shots: [['dashboard','/dashboard'],['plans','/plans'],['tenants','/tenants']] },
];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve(dir, port) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      let url = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(dir, url === '/' ? 'index.html' : url.slice(1));
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, 'index.html');
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(s);
    });
    srv.on('error', reject);
    srv.listen(port, () => resolve(srv));
  });
}
async function main() {
  fs.mkdirSync('scratch/shots2', { recursive: true });
  const servers = [];
  for (const a of APPS) servers.push(await serve(a.dir, a.port));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-web-security'] });
  for (const a of APPS) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript((ls) => { for (const k of Object.keys(ls)) { try { localStorage.setItem(k, ls[k]); } catch (e) {} } }, a.ls);
    const page = await ctx.newPage();
    for (const s of a.shots) {
      const url = 'http://127.0.0.1:' + a.port + s[1];
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
        try { await page.waitForFunction(() => document.body.innerText.length > 100, { timeout: 8000 }); } catch (e) {}
        await page.waitForTimeout(3000);
        await page.screenshot({ path: 'scratch/shots2/' + a.name + '-' + s[0] + '.jpg', type: 'jpeg', quality: 60 });
        console.log('SHOT ' + a.name + '-' + s[0]);
      } catch (e) { console.log('FAIL ' + a.name + '-' + s[0] + ' ' + e.message.slice(0, 120)); }
    }
    await ctx.close();
  }
  await browser.close();
  for (const srv of servers) srv.close();
  console.log('DONE-V3');
}
main().catch(e => { console.error('FATAL ' + e.message); process.exit(1); });
