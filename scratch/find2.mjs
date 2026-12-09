import fs from 'node:fs';
import path from 'node:path';
const hits = [];
(function w(x) {
  for (const e of fs.readdirSync(x, { withFileTypes: true })) {
    const fp = path.join(x, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') w(fp); }
    else if (fp.endsWith('.ts')) {
      const t = fs.readFileSync(fp, 'utf8');
      if (t.includes('registerIdentityRoutes')) hits.push(path.relative('.', fp));
    }
  }
})('apps/api/src');
console.log(hits.join('\n'));
