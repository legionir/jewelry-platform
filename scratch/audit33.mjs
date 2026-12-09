import fs from 'node:fs';
const NL = String.fromCharCode(10);
let s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
function mustHave(x) { if (!s.includes(x)) throw new Error('anchor missing: ' + x); }
// 1. inline CredentialsTable before OrganizationsTable (anchor exists)
mustHave('export interface OrganizationsTable {');
s = s.replace('export interface OrganizationsTable {', 'export interface CredentialsTable {' + NL + '  id: Generated<string>;' + NL + '  user_id: string;' + NL + '  type: string;' + NL + '  secret_hash: string;' + NL + '  label: string | null;' + NL + '  created_at: Generated<Date>;' + NL + '  rotated_at: Date | null;' + NL + '  revoked_at: Date | null;' + NL + '  revoked_reason: string | null;' + NL + '}' + NL + NL + 'export interface OrganizationsTable {');
// 2. inline MembershipRolesTable + RolePermissionsTable before MembershipsTable? find its interface
const mi = s.indexOf('export interface MembershipsTable');
if (mi < 0) throw new Error('MembershipsTable interface missing');
const add2 = 'export interface MembershipRolesTable {' + NL + '  id: Generated<string>;' + NL + '  membership_id: string;' + NL + '  organization_id: string;' + NL + '  role_code: string;' + NL + '  scope_type: Generated<string>;' + NL + '  scope_id: string | null;' + NL + '  assigned_by: string | null;' + NL + '  assigned_at: Generated<Date>;' + NL + '  revoked_at: Date | null;' + NL + '}' + NL + NL + 'export interface RolePermissionsTable {' + NL + '  id: Generated<string>;' + NL + '  organization_id: string;' + NL + '  role_code: string;' + NL + '  permission_code: string;' + NL + '  resource_scope: Generated<string>;' + NL + '  effect: Generated<string>;' + NL + '  seed_version: Generated<number>;' + NL + '  updated_by: string | null;' + NL + '  updated_at: Generated<Date>;' + NL + '}' + NL + NL;
s = s.slice(0, mi) + add2 + s.slice(mi);
// 3. Database entries
const db1 = '  memberships: MembershipsTable;';
mustHave(db1);
s = s.replace(db1, '  credentials: CredentialsTable;' + NL + '  membership_roles: MembershipRolesTable;' + NL + db1);
s = s.replace('  moderation_reports: ModerationReportsTable;', '  moderation_reports: ModerationReportsTable;' + NL + '  product_compliance_data: ProductComplianceDataTable;' + NL + '  public_listings: PublicListingsTable;' + NL + '  rate_observations: RateObservationsTable;' + NL + '  role_permissions: RolePermissionsTable;');
s = s.replace('  support_tickets: SupportTicketsTable;', '  support_tickets: SupportTicketsTable;' + NL + '  trade_references: TradeReferencesTable;');
// 4. imports for commerce/platform tables
mustHave('  ModerationReportsTable,');
s = s.replace('  ModerationReportsTable,', '  ModerationReportsTable,' + NL + '  ProductComplianceDataTable,' + NL + '  PublicListingsTable,' + NL + '  RateObservationsTable,' + NL + '  RolePermissionsTable,');
s = s.replace('  SupportTicketsTable,', '  SupportTicketsTable,' + NL + '  TradeReferencesTable,');
// MembershipRolesTable is inline, ensure NOT imported
if (s.includes('  MembershipRolesTable,')) throw new Error('MembershipRolesTable wrongly in import list');
// 5. tenant list
for (const t of ['membership_roles', 'role_permissions', 'product_compliance_data', 'public_listings', 'rate_observations', 'trade_references']) mustHave("  '" + t + "',");
throw new Error('STOP-risk: tenant entries already present?');
