import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/gold-ledger/presentation/gold-ledger.routes.ts', 'utf8');
console.log(t.slice(0, 2600));
