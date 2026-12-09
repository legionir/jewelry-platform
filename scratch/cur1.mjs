import fs from 'node:fs';
const NL = String.fromCharCode(10);
// membership: currentUserId
let m = fs.readFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.ts', 'utf8');
const i = m.indexOf('function currentUserId');
console.log(m.slice(i, i + 300));
