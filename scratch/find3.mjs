import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/app.ts', 'utf8');
console.log('app.ts lines:' + t.split(/\r?\n/).length);
console.log(t.slice(0, 4000));
