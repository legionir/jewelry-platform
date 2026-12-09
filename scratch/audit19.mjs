import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const mg = path.join(root, 'packages/database/src/migrations');
for (const f of fs.readdirSync(mg).sort()) {
  if (!f.endsWith('.ts') || ['index.ts','runner.ts','rls.ts'].includes(f) || f.endsWith('.test.ts')) continue;
  const t = fs.readFileSync(path.join(mg, f), 'utf8');
  const tables = [...t.matchAll(/createTable\s*\(\s*['"`]([a-z_\.]+)['"`]/g)].map(m => m[1]);
  console.log(f + ' :: ' + tables.join(', '));
}
