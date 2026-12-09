import fs from 'node:fs';
const files = [
  'apps/api/src/contexts/identity/presentation/identity.routes.ts',
  'apps/api/src/contexts/organizations/presentation/organizations.routes.ts',
  'apps/api/src/contexts/memberships/presentation/membership.routes.ts',
  'apps/api/src/contexts/gold-ledger/presentation/gold-ledger.routes.ts',
  'apps/api/src/contexts/financial-accounting/presentation/financial.routes.ts',
];
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  const i = t.indexOf('export interface');
  let j = t.indexOf('}', i);
  let depth = 0;
  for (let k = i; k < t.length; k++) { if (t[k] === '{') depth++; if (t[k] === '}') { depth--; if (depth === 0) { j = k; break; } } }
  console.log('##### ' + f);
  console.log(t.slice(i, j + 1));
}
