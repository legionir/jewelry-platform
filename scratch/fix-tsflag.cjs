const fs = require('fs');
const apps = ['manufacturer-web','retailer-web','wholesaler-web','consumer-web','keifi-web','platform-admin-web'];
for (const a of apps) {
  const f = 'apps/' + a + '/tsconfig.json';
  let s = fs.readFileSync(f, 'utf8');
  const before = s.length;
  s = s.replace(/\s*"allowImportingTsExtensions":\s*true,?\n/, '\n');
  if (s.length !== before) { fs.writeFileSync(f, s); console.log('fixed ' + a); }
  else console.log('MISS ' + a);
}
