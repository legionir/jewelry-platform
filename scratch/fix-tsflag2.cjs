const fs = require('fs');
const files = ['tsconfig.base.json','apps/manufacturer-web/tsconfig.json','apps/retailer-web/tsconfig.json','apps/wholesaler-web/tsconfig.json','apps/consumer-web/tsconfig.json','apps/keifi-web/tsconfig.json','apps/platform-admin-web/tsconfig.json'];
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  if (!s.includes('allowImportingTsExtensions')) {
    s = s.replace('"noEmit": true,', '"noEmit": true,\n    "allowImportingTsExtensions": true,\n    "rewriteRelativeImportExtensions": true,');
    fs.writeFileSync(f, s);
    console.log('restored ' + f);
  } else if (!s.includes('rewriteRelativeImportExtensions')) {
    s = s.replace('"allowImportingTsExtensions": true,', '"allowImportingTsExtensions": true,\n    "rewriteRelativeImportExtensions": true,');
    fs.writeFileSync(f, s);
    console.log('added-rewrite ' + f);
  } else console.log('ok ' + f);
}
