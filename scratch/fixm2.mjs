import fs from 'node:fs';
const P = 'apps/api/src/routes/mounts.test.ts';
let t = fs.readFileSync(P, 'utf8');
const i = t.indexOf('const EXPECTED_PREFIXES = [');
const j = t.indexOf('];', i);
if (i < 0 || j < 0) throw new Error('list anchor missing');
const NL = String.fromCharCode(10);
const fresh = 'const PROBES = [' + NL +
  "  '/audit-events'," + NL +
  "  '/outbox-messages'," + NL +
  "  '/plans'," + NL +
  "  '/catalog/families'," + NL +
  "  '/parties'," + NL +
  "  '/production-orders'," + NL +
  "  '/rfqs'," + NL +
  "  '/sales/shipments'," + NL +
  "  '/pricing/lists'," + NL +
  "  '/documents/templates'," + NL +
  "  '/reports'," + NL +
  "  '/discovery/sellers'," + NL +
  "  '/admin/tenants'," + NL +
  "  '/auth/matrix'," + NL +
  "  '/api/v1/keifi/trade-templates'," + NL +
  "  '/api/v1/import/mappings'," + NL +
  "  '/api/v1/compliance/rulebooks/versions'," + NL +
  "  '/ops/health'," + NL +
  "  '/organizations/org-1/members'," + NL +
  "  '/metal-accounts'," + NL +
  "  '/accounts'," + NL +
  "  '/warehouses'," + NL +
  "  '/network/relationships'," + NL +
  "  '/notifications'," + NL +
  '];';
t = t.slice(0, i) + fresh + t.slice(j + 2);
const oldTest = t.indexOf("it('همه namespace");
const endOld = t.indexOf('});', t.indexOf('toBe(true);', oldTest)) + 3;
const newTest = "it('همه namespaceهای مورد انتظار سوار شده‌اند (404 نمی‌دهند)', async () => {" + NL +
  '    for (const url of PROBES) {' + NL +
  "      const response = await app.inject({ method: 'GET', url, headers: { 'x-organization-id': 'org-1' } });" + NL +
  "      expect(response.statusCode, 'GET ' + url).not.toBe(404);" + NL +
  '    }' + NL +
  '  });';
t = t.slice(0, oldTest) + newTest + t.slice(endOld);
// remove debug print
t = t.replace(/\s*console\.log\('TREE-HEAD:'[^;]*;/, '');
fs.writeFileSync(P, t);
console.log('rewritten');
