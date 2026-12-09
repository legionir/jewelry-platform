const fs = require('fs');
const path = require('path');
function walk(d, out) {
  for (const e of fs.readdirSync(d)) {
    if (e === 'node_modules' || e === 'dist' || e === '.angular') continue;
    const p = path.join(d, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/tsconfig.*\.json$/.test(e)) out.push(p);
  }
}
const files = []; walk('.', files);
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  if (s.includes('allowImportingTsExtensions')) console.log('HAS ' + f);
}
console.log('checked ' + files.length);
