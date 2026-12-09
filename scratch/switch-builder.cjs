const fs = require('fs');
const apps = ['manufacturer-web','retailer-web','wholesaler-web','consumer-web','keifi-web','platform-admin-web'];
for (const a of apps) {
  const f = 'apps/' + a + '/angular.json';
  let s = fs.readFileSync(f, 'utf8');
  s = s.split('"builder": "@angular-devkit/build-angular:browser"').join('"builder": "@angular/build:application"');
  s = s.split('"main": "src/main.ts"').join('"browser": "src/main.ts"');
  fs.writeFileSync(f, s);
  console.log(a + ' switched');
}
