import fs from 'node:fs';
const d = 'apps/api/src/contexts/gold-ledger/application/';
console.log(fs.readdirSync(d).join(','));
for (const f of ['create-metal-account.ts', 'get-balance.ts', 'post-movement.ts']) {
  const t = fs.readFileSync(d + f, 'utf8');
  const i = t.indexOf('export interface');
  let depth = 0, j = i;
  for (let k = i; k < t.length; k++) { if (t[k] === '{') depth++; if (t[k] === '}') { depth--; if (depth === 0) { j = k; break; } } }
  console.log('##### ' + f + ' :: ' + t.slice(i, j + 1).replace(/\s+/g, ' '));
}
