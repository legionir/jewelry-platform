const fs = require('fs');
const path = require('path');
function walk(d, out) {
  for (const e of fs.readdirSync(d)) {
    if (e === 'node_modules' || e === 'dist' || e === '.angular') continue;
    const p = path.join(d, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (e.endsWith('.ts')) out.push(p);
  }
}
const files = []; walk('packages', files);
let n = 0;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/from\s*['"]([^'"]+\.ts)['"]/g)) { n++; if (n <= 15) console.log(f + ' :: ' + m[1]); }
}
console.log('total:' + n);
