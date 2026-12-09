const fs = require('fs');
const path = require('path');
let created = 0, missing = [];
function walk(d) {
  for (const e of fs.readdirSync(d)) {
    const p = path.join(d, e);
    if (e === 'node_modules') continue;
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    if (!e.endsWith('.component.ts')) continue;
    const s = fs.readFileSync(p, 'utf8');
    const m1 = s.match(/styleUrl:\s*'([^']+)'/);
    const m2 = s.match(/styleUrls:\s*\[([^\]]*)\]/);
    const refs = [];
    if (m1) refs.push(m1[1]);
    if (m2) { for (const q of m2[1].matchAll(/'([^']+)'/g)) refs.push(q[1]); }
    for (const r of refs) {
      const f = path.normalize(path.join(path.dirname(p), r));
      if (!fs.existsSync(f)) { fs.writeFileSync(f, ''); created++; missing.push(f); }
    }
  }
}
walk('packages/design-system-angular/src');
walk('apps/manufacturer-web/src');
console.log('scss created:' + created);
console.log(missing.slice(0,20).join('\n'));
