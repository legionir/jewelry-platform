const fs = require('fs');
const path = require('path');
async function main() {
  const dir = 'apps/manufacturer-web/src/assets/fonts';
  fs.mkdirSync(dir, { recursive: true });
  const url = 'https://cdn.jsdelivr.net/fontsource/fonts/vazirmatn@latest/arabic-400-normal.woff2';
  const res = await fetch(url);
  if (!res.ok) throw new Error('font fetch ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(path.join(dir, 'Vazirmatn-Regular.woff2'), buf);
  console.log('font bytes:' + buf.length);
}
main().catch(e => { console.error('FONT-ERR ' + e.message); process.exit(1); });
