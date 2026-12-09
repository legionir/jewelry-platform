import fs from 'node:fs';
function show(p, n) {
  console.log('##### ' + p);
  try { console.log(fs.readFileSync(p, 'utf8').slice(0, n)); }
  catch (e) { console.log('MISSING'); }
}
show('apps/api/src/contexts/identity/presentation/identity.routes.ts', 2000);
show('apps/api/src/contexts/pricing/presentation/pricing.routes.ts', 2000);
show('apps/api/src/contexts/network/presentation/network.routes.ts', 2000);
