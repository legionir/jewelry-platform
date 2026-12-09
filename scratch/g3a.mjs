import fs from 'node:fs';
const NL = String.fromCharCode(10);
const e = fs.readFileSync('apps/api/src/contexts/authorization/domain/errors.ts', 'utf8');
console.log(e.slice(0, 900));
console.log('--- routes deps ---');
const r = fs.readFileSync('apps/api/src/contexts/authorization/presentation/authorization.routes.ts', 'utf8');
const i = r.indexOf('export interface AuthorizationRoutesDeps');
let d = 0, j = i;
for (let k = i; k < r.length; k++) { if (r[k] === '{') d++; if (r[k] === '}') { d--; if (d === 0) { j = k; break; } } }
console.log(r.slice(i, j + 1));
