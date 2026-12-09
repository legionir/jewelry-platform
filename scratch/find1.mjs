import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/routes/index.ts', 'utf8');
const idx = [];
let i = -1;
while (true) { i = t.indexOf('Identity', i + 1); if (i < 0) break; idx.push(i); }
console.log('count:' + idx.length);
for (const j of idx) console.log(j + ': ' + t.slice(j - 80, j + 80).replace(/\r?\n/g, ' | '));
