import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/pricing/application/pricing.ts', 'utf8');
const i = t.indexOf('snapshotPriceUseCase');
console.log(t.slice(Math.max(0, i - 600), i + 1200));
