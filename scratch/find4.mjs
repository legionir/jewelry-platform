import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/routes/index.ts', 'utf8');
const regs = [...t.matchAll(/register\w+\(app/g)].map(m => m[0]);
console.log(regs.join('\n'));
console.log('total:' + regs.length);
