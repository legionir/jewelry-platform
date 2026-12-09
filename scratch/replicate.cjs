const fs = require('fs');
const path = require('path');
const apps = ['retailer-web','wholesaler-web','consumer-web','keifi-web','platform-admin-web'];
const font = fs.readFileSync('apps/manufacturer-web/src/assets/fonts/Vazirmatn-Regular.woff2');
for (const a of apps) {
  const log = [];
  const ts = 'apps/' + a + '/tsconfig.json';
  let s = fs.readFileSync(ts, 'utf8');
  if (s.includes('"baseUrl"')) { s = s.replace(/\s*"baseUrl":\s*"[^"]*",?\n/, '\n'); fs.writeFileSync(ts, s); log.push('tsconfig'); }
  const sc = 'apps/' + a + '/src/styles.scss';
  let c = fs.readFileSync(sc, 'utf8');
  if (c.includes("@import '@jip/design-tokens/tokens'")) { c = c.replace("@import '@jip/design-tokens/tokens';\n\n", ''); fs.writeFileSync(sc, c); log.push('scss'); }
  const aj = 'apps/' + a + '/angular.json';
  let j = fs.readFileSync(aj, 'utf8');
  if (j.includes('"styles": ["src/styles.scss"]')) { j = j.replace('"styles": ["src/styles.scss"]', '"styles": ["../../packages/design-tokens/src/tokens.css", "src/styles.scss"]'); fs.writeFileSync(aj, j); log.push('angular.json'); }
  const fd = 'apps/' + a + '/src/assets/fonts';
  fs.mkdirSync(fd, { recursive: true });
  fs.writeFileSync(path.join(fd, 'Vazirmatn-Regular.woff2'), font);
  log.push('font');
  console.log(a + ': ' + log.join(','));
}
