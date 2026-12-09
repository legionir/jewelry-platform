import fs from 'node:fs';
const NL = String.fromCharCode(10);
let t = fs.readFileSync('packages/database/src/migrations/rls.test.ts', 'utf8');
if (!t.includes("'024_outbox_envelope'," + NL + '];')) throw new Error('anchor missing');
t = t.replace("'024_outbox_envelope'," + NL + '];', "'024_outbox_envelope'," + NL + "  '025_identity_credentials'," + NL + "  '026_membership_roles'," + NL + "  '027_role_permissions'," + NL + "  '028_catalog_compliance_listings'," + NL + "  '029_pricing_observations'," + NL + "  '030_network_trade_refs'," + NL + '];');
t = t.replace('001 تا 024', '001 تا 030');
fs.writeFileSync('packages/database/src/migrations/rls.test.ts', t);
console.log('rls.test updated');
