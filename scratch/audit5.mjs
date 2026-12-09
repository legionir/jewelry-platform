import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
function ls(d) {
  const out = [];
  (function w(x) {
    for (const e of fs.readdirSync(x, { withFileTypes: true })) {
      const fp = path.join(x, e.name);
      if (e.isDirectory()) w(fp);
      else if (e.name.endsWith('.ts') && e.name.indexOf('.test.') < 0) out.push(path.relative(root, fp));
    }
  })(d);
  return out.sort();
}
for (const c of ['authorization', 'gold-ledger', 'financial-accounting', 'import', 'sales', 'inventory', 'identity']) {
  console.log('=== ' + c + ' ===');
  for (const f of ls(path.join(root, 'apps/api/src/contexts', c))) console.log(' ' + f);
}
