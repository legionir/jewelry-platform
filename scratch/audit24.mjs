import fs from 'node:fs';
const m = fs.readFileSync('packages/database/src/migrations/001_initial.ts', 'utf8');
const i = m.indexOf('function createMemberships');
console.log(m.slice(i, i + 1600));
console.log('===== membership domain files =====');
console.log(fs.readdirSync('apps/api/src/contexts/memberships/domain').join('\n'));
console.log('===== rbac head =====');
console.log(fs.readFileSync('apps/api/src/contexts/memberships/domain/rbac.ts', 'utf8').slice(0, 1200));
