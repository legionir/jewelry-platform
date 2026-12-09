import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/audit/presentation/audit.routes.ts', 'utf8');
console.log(t.slice(0, 1800));
