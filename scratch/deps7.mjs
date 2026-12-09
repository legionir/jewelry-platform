import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/identity/infrastructure/sms-provider.ts', 'utf8');
console.log(t.slice(0, 1000));
console.log('--- membership test stub ---');
const m = fs.readFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.test.ts', 'utf8');
const i = m.indexOf('smsSender');
console.log(m.slice(Math.max(0, i - 400), i + 400));
