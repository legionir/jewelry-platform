const fs = require('fs');
const apps = ['manufacturer-web','retailer-web','wholesaler-web','consumer-web','keifi-web','platform-admin-web'];
for (const a of apps) {
  const d = 'apps/' + a + '/dist/' + a;
  try {
    const files = fs.readdirSync(d).map(f => f + ':' + fs.statSync(d + '/' + f).size).join(', ');
    console.log(a + ' => ' + files);
  } catch (e) { console.log(a + ' NODIST'); }
}
