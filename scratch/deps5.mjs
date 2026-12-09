import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/routes/index.ts', 'utf8');
const i = t.indexOf('export function registerRoutes');
console.log(t.slice(i, i + 600));
console.log('--- memberships sms sender impl ---');
const m = fs.readFileSync('apps/api/src/contexts/memberships/application/ports.ts', 'utf8');
console.log(m.slice(m.indexOf('SmsSender'), m.indexOf('SmsSender') + 700));
