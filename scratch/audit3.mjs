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
// A. endpoints per routes file
console.log('=== ENDPOINTS ===');
walk(path.join(root, 'apps/api/src/contexts'), (fp) => {
  if (!/\.routes\.ts$/.test(fp)) return;
  const t = fs.readFileSync(fp, 'utf8');
  const eps = [...t.matchAll(/\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g)].map(m => m[1] + ' ' + m[2]);
  const rel = path.relative(path.join(root, 'apps/api/src/contexts'), fp);
  console.log(rel + ' => ' + eps.length);
  for (const e of eps.slice(0, 30)) console.log('   ' + e);
});
// B. spec permission codes
const spec = fs.readFileSync(path.join(root, 'jewelry-platform-spec/PERMISSIONS_MATRIX.md'), 'utf8');
const codes = [...spec.matchAll(/`([a-z_]+:[a-z_]+|[a-z_]+\.[a-z_]+)`/g)].map(m => m[1]);
console.log('=== SPEC CODES ===');
console.log([...new Set(codes)].slice(0, 80).join(', '));
