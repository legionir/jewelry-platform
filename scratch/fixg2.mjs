import fs from 'node:fs';
const NL = String.fromCharCode(10);
let m = fs.readFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.ts', 'utf8');
m = m.split('assignedBy: userIdOf(request),').join('assignedBy: currentUserId(request),');
fs.writeFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.ts', m);
// identity: fallback + rotate endpoint
let r = fs.readFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
mustHave(r, 'function userIdOf(request', 'uid');
r = r.replace('function userIdOf(request: { headers: Record<string, unknown> }): string {',
  '/** مخزن اعتبار با fallback سازگار با تست‌های قدیمی. */' + NL +
  'function credentialRepoOf(deps: { credentialRepository?: CredentialRepository }): CredentialRepository {' + NL +
  '  if (deps.credentialRepository === undefined) {' + NL +
  '    deps.credentialRepository = new InMemoryCredentialRepository();' + NL +
  '  }' + NL +
  '  return deps.credentialRepository;' + NL +
  '}' + NL + NL +
  'function userIdOf(request: { headers: Record<string, unknown> }): string {');
r = r.split('{ credentialRepository: deps.credentialRepository, idGenerator: deps.idGenerator }').join('{ credentialRepository: credentialRepoOf(deps), idGenerator: deps.idGenerator }');
// add rotate endpoint before logout-all comment
mustHave(r, '  // POST /auth/logout-all', 'lo');
const rot = [
  '  // POST /auth/credentials/:id/rotate — چرخش secret اعتبار خود.',
  "  app.post('/auth/credentials/:id/rotate', {",
  '    async handler(request, reply) {',
  '      const { id } = request.params as { id: string };',
  '      const caller = userIdOf(request);',
  '      const result = await rotateCredentialUseCase(',
  '        { credentialRepository: credentialRepoOf(deps), idGenerator: deps.idGenerator },',
  '        { id, userId: caller },',
  '      );',
  '      return reply.status(200).send({ id: result.credential.id, secret: result.secret });',
  '    },',
  '  });',
  '',
].join(NL);
r = r.replace('  // POST /auth/logout-all', rot + '  // POST /auth/logout-all');
fs.writeFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', r);
console.log('patched');
