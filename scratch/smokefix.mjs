import fs from 'node:fs';
let t = fs.readFileSync('scratch/smoke1.mjs', 'utf8');
t = t.replace("'./src/app.ts'", "'../apps/api/src/app.ts'");
fs.writeFileSync('scratch/smoke1.mjs', t);
console.log('fixed');
