import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const spec = fs.readFileSync(path.join(root, 'jewelry-platform-spec/DATA_MODEL.md'), 'utf8');
const specTables = [...spec.matchAll(/###\s+`([a-z_]+\.[a-z_]+)`/g)].map(m => m[1]).sort();
console.log('SPEC tables: ' + specTables.length);
const mg = path.join(root, 'packages/database/src/migrations');
const have = new Set();
for (const f of fs.readdirSync(mg)) {
  if (!f.endsWith('.ts') || ['index.ts','runner.ts','rls.ts'].includes(f) || f.endsWith('.test.ts')) continue;
  const t = fs.readFileSync(path.join(mg, f), 'utf8');
  for (const m of t.matchAll(/createTable\s*\(\s*['"`]([a-z_\.]+)['"`]/g)) have.add(m[1]);
}
const norm = s => s.replace(/_/g, '').toLowerCase();
const haveN = new Set([...have].map(norm));
console.log('MIGRATION tables: ' + have.size);
for (const t of specTables) {
  const parts = t.split('.');
  const short = parts[1];
  const hit = haveN.has(norm(t)) || haveN.has(norm(parts[0] + short)) || [...have].some(h => norm(h).endsWith(norm(short)));
  console.log((hit ? 'OK   ' : 'MISS ') + t);
}
