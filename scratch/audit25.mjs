import fs from 'node:fs';
console.log('===== authorization.ts (domain) =====');
console.log(fs.readFileSync('apps/api/src/contexts/authorization/domain/authorization.ts', 'utf8').slice(0, 2000));
console.log('===== membership.ts role =====');
const mm = fs.readFileSync('apps/api/src/contexts/memberships/domain/membership.ts', 'utf8');
console.log(mm.slice(0, 1200));
console.log('===== vitest config =====');
try { console.log(fs.readFileSync('apps/api/vitest.config.ts', 'utf8').slice(0, 800)); } catch (e) { console.log('no vitest.config.ts; package?'); console.log(fs.readdirSync('apps/api').join(',')); }
