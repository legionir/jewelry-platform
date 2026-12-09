import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/routes/index.ts', 'utf8');
console.log(t.slice(-1800));
