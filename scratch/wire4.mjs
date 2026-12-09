import fs from 'node:fs';
const P = 'apps/api/src/routes/index.ts';
const L = fs.readFileSync(P, 'utf8').split(/\r?\n/);
if (!L[245].includes('InMemoryFaPaymentRepository') || !L[535].includes('new InMemoryPaymentRepository')) throw new Error('unexpected state');
L[245] = L[245].replace('InMemoryFaPaymentRepository', 'InMemoryPaymentRepository');
L[535] = L[535].replace('new InMemoryPaymentRepository', 'new InMemoryFaPaymentRepository');
fs.writeFileSync(P, L.join('\n'));
console.log('swapped');
