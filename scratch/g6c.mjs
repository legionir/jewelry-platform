import fs from 'node:fs';
const P = 'apps/api/src/contexts/pricing/presentation/pricing.routes.ts';
let r = fs.readFileSync(P, 'utf8');
const i = r.indexOf('pricing.schemas.js');
console.log(JSON.stringify(r.slice(Math.max(0, i - 160), i + 40)));
