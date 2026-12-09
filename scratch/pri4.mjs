import fs from 'node:fs';
console.log(fs.readFileSync('apps/api/src/contexts/pricing/domain/errors.ts', 'utf8').slice(0, 700));
console.log('--- money ---');
console.log(fs.readFileSync('apps/api/src/contexts/pricing/domain/money.ts', 'utf8').slice(0, 900));
