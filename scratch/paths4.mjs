import fs from 'node:fs';
for (const f of ['apps/api/src/contexts/network/presentation/network.routes.ts', 'apps/api/src/contexts/notifications/presentation/notification.routes.ts', 'apps/api/src/contexts/organizations/presentation/organizations.routes.ts', 'apps/api/src/contexts/financial-accounting/presentation/financial.routes.ts', 'apps/api/src/contexts/inventory/presentation/inventory.routes.ts', 'apps/api/src/contexts/consumer-discovery/presentation/discovery.routes.ts']) {
  const t = fs.readFileSync(f, 'utf8');
  const gets = [...t.matchAll(/app\.get\s*\(\s*['"`]([^'"`]+)['"`]/g)].map(m => m[1]);
  console.log(f.split('/contexts/')[1].split('/')[0] + ' GET: ' + gets.slice(0, 6).join(' | '));
}
