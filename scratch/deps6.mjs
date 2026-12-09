import fs from 'node:fs';
console.log('memberships infra: ' + fs.readdirSync('apps/api/src/contexts/memberships/infrastructure').join(','));
const t = fs.readFileSync('apps/api/src/contexts/memberships/infrastructure/in-memory.repositories.ts', 'utf8');
const cl = [...t.matchAll(/export class (\w+)/g)].map(m => m[1]);
console.log(cl.join(','));
console.log('has SmsSender impl: ' + /SmsSender/.test(t));
