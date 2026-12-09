import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
function grep(dir, pat, n) {
  const out = [];
  (function w(x) {
    for (const e of fs.readdirSync(x, { withFileTypes: true })) {
      const fp = path.join(x, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') w(fp); }
      else if (/\.ts$/.test(fp) && !/\.test\.ts$/.test(fp)) {
        const t = fs.readFileSync(fp, 'utf8');
        const m = t.match(pat);
        if (m) out.push(path.relative(root, fp) + ' :: ' + m[0].slice(0, 100));
      }
    }
  })(dir);
  console.log('--- ' + pat + ' (first ' + n + ') ---');
  for (const l of out.slice(0, n)) console.log(l);
  if (!out.length) console.log('(no hits)');
}
const A = path.join(root, 'apps/api/src/contexts');
grep(path.join(A, 'billing'), /entitlement/i, 12);
grep(path.join(A, 'memberships'), /custom.?role|role_permissions|permissions\s*:\s*\[/i, 12);
grep(path.join(A, 'consumer-discovery'), /listing|publish/i, 15);
grep(path.join(A, 'network'), /trade.?reference/i, 8);
grep(path.join(A, 'pricing'), /observation|rate.?feed|market.?rate/i, 8);
grep(path.join(A, 'compliance'), /2132|hallmark|standard|استاندارد|عیار/i, 12);
grep(path.join(A, 'identity'), /password/i, 8);
