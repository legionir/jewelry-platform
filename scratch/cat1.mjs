import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/catalog/presentation/catalog.routes.ts', 'utf8');
const i = t.indexOf('export interface CatalogRoutesDeps');
let d = 0, j = i;
for (let k = i; k < t.length; k++) { if (t[k] === '{') d++; if (t[k] === '}') { d--; if (d === 0) { j = k; break; } } }
console.log(t.slice(i, j + 1));
console.log('--- errors ---');
console.log(fs.readFileSync('apps/api/src/contexts/catalog/domain/errors.ts', 'utf8').slice(0, 1200));
