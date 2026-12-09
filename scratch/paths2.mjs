import fs from 'node:fs';
import path from 'node:path';
const first = new Set();
(function w(x) {
  for (const e of fs.readdirSync(x, { withFileTypes: true })) {
    const fp = path.join(x, e.name);
    if (e.isDirectory()) w(fp);
    else if (/\.routes\.ts$/.test(fp)) {
      const t = fs.readFileSync(fp, 'utf8');
      for (const m of t.matchAll(/\.(get|post|put|patch|delete)\s*\(\s*['"`](\/[^'"`?:]+)/g)) {
        const seg = m[2].split('/').filter(Boolean)[0];
        if (seg && !seg.startsWith(':')) first.add('/' + seg);
      }
    }
  }
})('apps/api/src/contexts');
console.log([...first].sort().join('\n'));
