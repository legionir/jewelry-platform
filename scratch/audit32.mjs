import fs from 'node:fs';
const commerceAdd = fs.readFileSync('scratch/frag-commerce.txt', 'utf8');
fs.appendFileSync('packages/database/src/tables/commerce.ts', commerceAdd);
const platformAdd = fs.readFileSync('scratch/frag-platform.txt', 'utf8');
fs.appendFileSync('packages/database/src/tables/platform.ts', platformAdd);
let s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
function mustHave(x) { if (!s.includes(x)) throw new Error('anchor missing: ' + x); }
const NL = String.fromCharCode(10);
const cred = 'export interface CredentialsTable {' + NL + '  id: Generated<string>;' + NL + '  user_id: string;' + NL + '  type: string;' + NL + '  secret_hash: string;' + NL + '  label: string | null;' + NL + '  created_at: Generated<Date>;' + NL + '  rotated_at: Date | null;' + NL + '  revoked_at: Date | null;' + NL + '  revoked_reason: string | null;' + NL + '}' + NL + NL + 'export interface OrganizationsTable {';
s = s.replace('export interface OrganizationsTable {', cred);
for (const pair of [['  MembershipsTable,', '  MembershipRolesTable,'], ['  ModerationReportsTable,', '  ModerationReportsTable,' + NL + '  ProductComplianceDataTable,' + NL + '  PublicListingsTable,' + NL + '  RateObservationsTable,' + NL + '  RolePermissionsTable,'], ['  SupportTicketsTable,', '  SupportTicketsTable,' + NL + '  TradeReferencesTable,']]) {
  mustHave(pair[0]);
  s = s.replace(pair[0], pair[1]);
}
const db1 = '  memberships: MembershipsTable;';
mustHave(db1);
s = s.replace(db1, '  credentials: CredentialsTable;' + NL + '  membership_roles: MembershipRolesTable;' + NL + db1);
s = s.replace('  moderation_reports: ModerationReportsTable;', '  moderation_reports: ModerationReportsTable;' + NL + '  product_compliance_data: ProductComplianceDataTable;' + NL + '  public_listings: PublicListingsTable;' + NL + '  rate_observations: RateObservationsTable;' + NL + '  role_permissions: RolePermissionsTable;');
s = s.replace('  support_tickets: SupportTicketsTable;', '  support_tickets: SupportTicketsTable;' + NL + '  trade_references: TradeReferencesTable;');
for (const t of ['membership_roles', 'role_permissions', 'product_compliance_data', 'public_listings', 'rate_observations', 'trade_references']) mustHave("  '" + t + "',");
s = s.replace("  'memberships',", "  'membership_roles'," + NL + "  'memberships',");
s = s.replace("  'moderation_reports',", "  'moderation_reports'," + NL + "  'product_compliance_data'," + NL + "  'public_listings'," + NL + "  'rate_observations'," + NL + "  'role_permissions',");
s = s.replace("  'support_tickets',", "  'support_tickets'," + NL + "  'trade_references',");
fs.writeFileSync('packages/database/src/schema.ts', s);
console.log('schema updated OK');
let m = fs.readFileSync('packages/database/src/migrations/index.ts', 'utf8');
const imp = "import { migration as outboxEnvelope } from './024_outbox_envelope.ts';";
if (!m.includes(imp)) throw new Error('migration import anchor missing');
m = m.replace(imp, imp + NL + "import { migration as identityCredentials } from './025_identity_credentials.ts';" + NL + "import { migration as membershipRoles } from './026_membership_roles.ts';" + NL + "import { migration as rolePermissions } from './027_role_permissions.ts';" + NL + "import { migration as catalogComplianceListings } from './028_catalog_compliance_listings.ts';" + NL + "import { migration as pricingObservations } from './029_pricing_observations.ts';" + NL + "import { migration as networkTradeRefs } from './030_network_trade_refs.ts';");
const arr = '  outboxEnvelope,';
if (!m.includes(arr)) throw new Error('migration array anchor missing');
m = m.replace(arr, arr + NL + '  identityCredentials,' + NL + '  membershipRoles,' + NL + '  rolePermissions,' + NL + '  catalogComplianceListings,' + NL + '  pricingObservations,' + NL + '  networkTradeRefs,');
fs.writeFileSync('packages/database/src/migrations/index.ts', m);
console.log('index updated OK');
