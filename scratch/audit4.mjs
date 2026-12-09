import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
function walk(x, cb) {
  for (const e of fs.readdirSync(x, { withFileTypes: true })) {
    const fp = path.join(x, e.name);
    if (e.isDirectory()) walk(fp, cb);
    else cb(fp);
  }
}
const rows = [];
walk(path.join(root, 'apps/api/src/contexts'), (fp) => {
  if (!/\.routes\.ts$/.test(fp)) return;
  const t = fs.readFileSync(fp, 'utf8');
  const eps = [...t.matchAll(/\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g)].map(m => m[1] + ' ' + m[2]);
  const rel = path.relative(path.join(root, 'apps/api/src/contexts'), fp);
  rows.push({ rel, n: eps.length, eps });
});
rows.sort((a,b)=>a.rel.localeCompare(b.rel));
let total = 0;
for (const r of rows) { console.log(r.rel + ' => ' + r.n); total += r.n; }
console.log('TOTAL endpoints: ' + total);
