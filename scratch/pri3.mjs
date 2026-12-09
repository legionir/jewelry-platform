import fs from 'node:fs';
console.log(fs.readFileSync('apps/api/src/contexts/pricing/presentation/pricing.schemas.ts', 'utf8').slice(0, 1200));
