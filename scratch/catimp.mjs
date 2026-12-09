import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/catalog/presentation/catalog.routes.ts', 'utf8');
console.log(t.slice(0, 1500));
