import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/catalog/application/ports.ts', 'utf8');
console.log(t.slice(0, 2200));
