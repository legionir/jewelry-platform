const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
const APPS = [
  { name: 'manufacturer', dir: 'apps/manufacturer-web/dist/manufacturer-web/browser', port: 8201, shots: [['dashboard','/dashboard?role=owner'],['production-orders','/production-orders?role=owner'],['karigars','/karigars?role=owner']] },
  { name: 'retailer', dir: 'apps/retailer-web/dist/retailer-web/browser', port: 8202, shots: [['dashboard','/dashboard?role=owner'],['pos','/pos?role=owner'],['catalog','/catalog?role=owner']] },
  { name: 'wholesaler', dir: 'apps/wholesaler-web/dist/wholesaler-web/browser', port: 8203, shots: [['dashboard','/dashboard?role=owner'],['rfqs','/rfqs?role=owner'],['sales-orders','/sales-orders?role=owner']] },
  { name: 'keifi', dir: 'apps/keifi-web/dist/keifi-web/browser', port: 8204, shots: [['dashboard','/dashboard?role=owner'],['trades','/trades?role=owner'],['pos','/pos?role=owner']] },
  { name: 'consumer', dir: 'apps/consumer-web/dist/consumer-web/browser', port: 8205, shots: [['catalog','/catalog'],['sellers','/sellers'],['dashboard','/dashboard']] },
  { name: 'admin', dir: 'apps/platform-admin-web/dist/platform-admin-web/browser', port: 8206, shots: [['dashboard','/dashboard'],['plans','/plans'],['tenants','/tenants']] },
];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve(dir, port) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let url = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(dir, url === '/' ? 'index.html' : url.slice(1));
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, 'index.html');
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(port, () => resolve(srv));
  });
}
async function main() {
  fs.mkdirSync('scratch/shots', { recursive: true });
  const servers = [];
  for (const a of APPS) servers.push(await serve(a.dir, a.port));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  for (const a of APPS) {
    for (const s of a.shots) {
      const url = 'http://127.0.0.1:' + a.port + s[1];
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(3000);
        await page.screenshot({ path: 'scratch/shots/' + a.name + '-' + s[0] + '.jpg', type: 'jpeg', quality: 60 });
        console.log('SHOT ' + a.name + '-' + s[0]);
      } catch (e) { console.log('FAIL ' + a.name + s[0] + ' ' + e.message.slice(0,120)); }
    }
  }
  await browser.close();
  for (const srv of servers) srv.close();
  console.log('DONE');
}
main().catch(e => { console.error('FATAL ' + e.message); process.exit(1); });
