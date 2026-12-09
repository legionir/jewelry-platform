import fs from 'node:fs';
for (const f of ['apps/api/src/contexts/organizations/presentation/organizations.routes.ts', 'apps/api/src/contexts/memberships/presentation/membership.routes.ts', 'apps/api/src/contexts/notifications/presentation/notification.routes.ts', 'apps/api/src/contexts/inventory/presentation/inventory.routes.ts', 'apps/api/src/contexts/financial-accounting/presentation/financial.routes.ts']) {
  const t = fs.readFileSync(f, 'utf8');
  const m = t.match(/export function (register\w+)/);
  console.log(f.split('/contexts/')[1] + ' => ' + (m ? m[1] : 'NOT FOUND'));
}
