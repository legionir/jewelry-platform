import fs from 'node:fs';
const P = 'apps/api/src/routes/mounts.test.ts';
let t = fs.readFileSync(P, 'utf8');
const i = t.indexOf('const EXPECTED_PREFIXES = [');
const j = t.indexOf('];', i);
if (i < 0 || j < 0) throw new Error('list anchor missing');
const fresh = 'const EXPECTED_PREFIXES = [' + '\n' +
  "  '/audit-events'," + '\n' +
  "  '/outbox-messages'," + '\n' +
  "  '/plans'," + '\n' +
  "  '/catalog'," + '\n' +
  "  '/parties'," + '\n' +
  "  '/production-orders'," + '\n' +
  "  '/rfqs'," + '\n' +
  "  '/sales'," + '\n' +
  "  '/pricing'," + '\n' +
  "  '/documents'," + '\n' +
  "  '/reports'," + '\n' +
  "  '/discovery'," + '\n' +
  "  '/admin'," + '\n' +
  "  '/auth'," + '\n' +
  "  '/api/v1/keifi'," + '\n' +
  "  '/api/v1/import'," + '\n' +
  "  '/api/v1/compliance'," + '\n' +
  "  '/ops'," + '\n' +
  "  '/organizations'," + '\n' +
  "  '/invitations'," + '\n' +
  "  '/metal-accounts'," + '\n' +
  "  '/accounts'," + '\n' +
  "  '/warehouses'," + '\n' +
  "  '/network'," + '\n' +
  "  '/notifications'," + '\n' +
  '];';
t = t.slice(0, i) + fresh + t.slice(j + 2);
fs.writeFileSync(P, t);
console.log('prefixes fixed');
