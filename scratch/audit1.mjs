import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
// 1. routes
const ri = fs.readFileSync(path.join(root,'apps/api/src/routes/index.ts'),'utf8');
const urls = [...ri.matchAll(/\/api\/v1\/[a-z0-9-]+/g)].map(m=>m[0]);
console.log('ROUTE namespaces: ' + [...new Set(urls)].join(', '));
console.log('ROUTE total refs: ' + urls.length);
// 2. tables
const md = path.join(root,'packages/database/src/migrations');
const tables = new Set();
for (const f of fs.readdirSync(md)) {
  if (!f.endsWith('.ts')) continue;
  if (['index.ts','runner.ts','rls.ts'].includes(f) || f.endsWith('.test.ts')) continue;
  const t = fs.readFileSync(path.join(md,f),'utf8');
  for (const m of t.matchAll(/createTable\s*\(\s*['"`]([a-z_\.]+)['"`]/g)) tables.add(m[1]);
}
console.log('TABLES count: ' + tables.size);
console.log([...tables].sort().join('\n'));
