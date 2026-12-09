import fs from 'node:fs';
console.log('pricing infra: ' + fs.readdirSync('apps/api/src/contexts/pricing/infrastructure').join(','));
const t = fs.readFileSync('apps/api/src/contexts/pricing/domain/pricing.ts', 'utf8');
const i = t.indexOf('export function snapshotRule');
console.log(t.slice(i, i + 800));
