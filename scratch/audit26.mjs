import fs from 'node:fs';
function show(p, n) {
  try { console.log('##### ' + p); console.log(fs.readFileSync(p, 'utf8').slice(0, n)); }
  catch (e) { console.log('##### ' + p + ' MISSING'); }
}
show('apps/api/src/contexts/authorization/domain/approval.ts', 1800);
show('apps/api/src/contexts/authorization/presentation/authorization.routes.ts', 2200);
show('apps/api/src/contexts/authorization/domain/index.ts', 500);
