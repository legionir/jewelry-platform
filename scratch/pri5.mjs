import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/pricing/presentation/pricing.routes.ts', 'utf8');
const i = t.indexOf('/pricing/snapshot');
console.log(t.slice(Math.max(0, i - 200), i + 900));
console.log('TAIL:');
console.log(t.slice(-300));
