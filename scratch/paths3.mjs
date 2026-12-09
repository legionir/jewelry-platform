import fs from 'node:fs';
for (const f of ['apps/api/src/contexts/keifi/presentation/keifi.routes.ts', 'apps/api/src/contexts/import/presentation/import.routes.ts', 'apps/api/src/contexts/compliance/presentation/compliance.routes.ts', 'apps/api/src/contexts/memberships/presentation/membership.routes.ts', 'apps/api/src/contexts/catalog/presentation/catalog.routes.ts', 'apps/api/src/contexts/documents/presentation/documents.routes.ts', 'apps/api/src/contexts/reporting/presentation/reporting.routes.ts', 'apps/api/src/contexts/consumer-discovery/presentation/discovery.routes.ts', 'apps/api/src/contexts/platform-admin/presentation/platform-admin.routes.ts', 'apps/api/src/contexts/authorization/presentation/authorization.routes.ts', 'apps/api/src/contexts/ops/presentation/ops.routes.ts']) {
  const t = fs.readFileSync(f, 'utf8');
  const eps = [...t.matchAll(/\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g)].map(m => m[1] + ' ' + m[2]);
  console.log('## ' + f.split('/contexts/')[1].split('/')[0] + ' => ' + eps.slice(0, 8).join(' | '));
}
