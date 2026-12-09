import fs from 'node:fs';
import path from 'node:path';
function classes(dir) {
  const out = [];
  (function w(x) {
    for (const e of fs.readdirSync(x, { withFileTypes: true })) {
      const fp = path.join(x, e.name);
      if (e.isDirectory()) w(fp);
      else if (fp.endsWith('.ts') && !fp.endsWith('.test.ts')) {
        const t = fs.readFileSync(fp, 'utf8');
        for (const m of t.matchAll(/export class (InMemory\w+|Fake\w+|Local\w+)/g)) out.push(m[1] + ' @ ' + path.basename(fp));
      }
    }
  })(dir);
  return out;
}
for (const c of ['identity', 'organizations', 'memberships', 'gold-ledger', 'financial-accounting', 'inventory', 'network', 'notifications']) {
  console.log('=== ' + c);
  console.log(classes('apps/api/src/contexts/' + c + '/infrastructure').join('\n'));
}
console.log('=== gold-ledger GetBalanceDeps etc repos ===');
const g = fs.readFileSync('apps/api/src/contexts/gold-ledger/application/ports.ts', 'utf8');
console.log(g.slice(0, 1200));
