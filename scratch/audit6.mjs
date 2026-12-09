import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
function ls(d) {
  const out = [];
  (function w(x) {
    for (const e of fs.readdirSync(x, { withFileTypes: true })) {
      const fp = path.join(x, e.name);
      if (e.isDirectory()) w(fp);
      else if (e.name.endsWith('.ts')) out.push(path.basename(fp));
    }
  })(d);
  return out.sort();
}
console.log('AUTH: ' + ls(path.join(root, 'apps/api/src/contexts/authorization')).join(', '));
console.log('GOLD: ' + ls(path.join(root, 'apps/api/src/contexts/gold-ledger')).join(', '));
