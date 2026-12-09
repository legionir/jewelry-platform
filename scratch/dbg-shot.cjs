const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const dir = 'apps/manufacturer-web/dist/manufacturer-web';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
async function main() {
  const srv = http.createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(dir, url === '/' ? 'index.html' : url.slice(1));
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, 'index.html');
    console.log('REQ ' + url + ' -> ' + path.basename(file));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => srv.listen(8201, r));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', m => console.log('CON[' + m.type() + ']: ' + m.text().slice(0,250)));
  page.on('pageerror', e => console.log('PAGEERR: ' + String(e).slice(0,300)));
  await page.goto('http://127.0.0.1:8201/dashboard?role=owner', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('NAV ' + e.message.slice(0,120)));
  await page.waitForTimeout(5000);
  const info = await page.evaluate(() => ({ len: document.body.innerHTML.length, roots: (window.getAllAngularRootElements ? window.getAllAngularRootElements().length : 'n/a'), txt: document.body.innerText.slice(0,200) }));
  console.log('INFO ' + JSON.stringify(info));
  await browser.close();
  srv.close();
}
main().catch(e => { console.error('FATAL ' + e.message); process.exit(1); });
