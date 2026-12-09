import fs from 'node:fs';
for (const f of ['apps/api/src/contexts/audit/presentation/audit.routes.ts', 'apps/api/src/contexts/outbox/presentation/outbox.routes.ts', 'apps/api/src/contexts/billing/presentation/billing.routes.ts', 'apps/api/src/contexts/parties/presentation/party.routes.ts']) {
  const t = fs.readFileSync(f, 'utf8');
  const eps = [...t.matchAll(/\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g)].map(m => m[2]);
  console.log('##### ' + f.split('/contexts/')[1]);
  console.log(eps.slice(0, 12).join(' | '));
}
