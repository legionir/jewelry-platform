import fs from 'node:fs';
const NL = String.fromCharCode(10);
const t = fs.readFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.ts', 'utf8');
const fns = [...t.matchAll(/function (\w+)/g)].map(m => m[1]);
console.log(fns.join(','));
// fix 1: credentialRepository optional
let r = fs.readFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', 'utf8');
r = r.replace('  credentialRepository: CredentialRepository;', '  credentialRepository?: CredentialRepository;');
// lazy fallback helper: add after userIdOf
r = r.replace('function userIdOf(request: { headers: Record<string, unknown> }): string {',
  '/** مخزن اعتبار (سازگاری با تست‌های قدیمی بدون وابستگی). */' + NL +
  "import { InMemoryCredentialRepository } from '../infrastructure/credential.repository.js';" + NL + NL +
  'function userIdOf(request: { headers: Record<string, unknown> }): string {');
console.log('has userIdOf identity: ' + r.includes('function userIdOf'));
fs.writeFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', r);
