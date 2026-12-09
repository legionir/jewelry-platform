import fs from 'node:fs';
const P = 'apps/api/src/routes/index.ts';
const L = fs.readFileSync(P, 'utf8').split(/\r?\n/);
for (const n of [244, 245, 246, 247, 248, 534, 535, 536, 537, 538]) console.log(n + ': ' + L[n - 1]);
