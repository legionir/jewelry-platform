import fs from 'node:fs';
function show(p, n) {
  console.log('##### ' + p);
  try { console.log(fs.readFileSync(p, 'utf8').slice(0, n)); }
  catch (e) { console.log('MISSING'); }
}
show('apps/api/src/contexts/identity/application/ports.ts', 1200);
show('apps/api/src/contexts/pricing/application/ports.ts', 1500);
console.log('pricing application files: ' + fs.readdirSync('apps/api/src/contexts/pricing/application').join(','));
console.log('identity application files: ' + fs.readdirSync('apps/api/src/contexts/identity/application').join(','));
console.log('network application files: ' + fs.readdirSync('apps/api/src/contexts/network/application').join(','));
console.log('membership presentation: ' + fs.readdirSync('apps/api/src/contexts/memberships/presentation').join(','));
