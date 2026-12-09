import fs from 'node:fs';
const files = [
  'apps/api/src/contexts/identity/presentation/identity.routes.ts',
  'apps/api/src/contexts/organizations/presentation/organizations.routes.ts',
  'apps/api/src/contexts/memberships/presentation/membership.routes.ts',
  'apps/api/src/contexts/gold-ledger/presentation/gold-ledger.routes.ts',
  'apps/api/src/contexts/financial-accounting/presentation/financial.routes.ts',
  'apps/api/src/contexts/inventory/presentation/inventory.routes.ts',
  'apps/api/src/contexts/network/presentation/network.routes.ts',
  'apps/api/src/contexts/notifications/presentation/notification.routes.ts',
];
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  const i = t.indexOf('export interface');
  const j = t.indexOf('export function register');
  console.log('##### ' + f);
  console.log(t.slice(i, i + 900));
  console.log('  REG: ' + t.slice(j, j + 120).replace(/\r?\n/g, ' '));
}
