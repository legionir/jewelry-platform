import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/memberships/application/ports.ts', 'utf8');
const i = t.indexOf('SmsSender');
console.log(t.slice(Math.max(0, i - 120), i + 200));
