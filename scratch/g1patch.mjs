import fs from 'node:fs';
const NL = String.fromCharCode(10);
// 1. identity.routes.ts
let r = fs.readFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']: ' + x.slice(0, 60)); }
mustHave(r, "import { logout, logoutAll } from '../application/logout.js';", 'logout-import');
r = r.replace("import { logout, logoutAll } from '../application/logout.js';",
  "import { logout, logoutAll } from '../application/logout.js';" + NL +
  "import { issueCredentialUseCase, revokeCredentialUseCase, rotateCredentialUseCase, verifyCredentialUseCase } from '../application/credentials.js';" + NL +
  "import type { CredentialRepository } from '../application/credentials.js';" + NL +
  "import { CredentialType } from '../domain/credential.js';");
mustHave(r, '  smsProvider: SmsProvider;', 'deps');
r = r.replace('  smsProvider: SmsProvider;', '  smsProvider: SmsProvider;' + NL + '  credentialRepository: CredentialRepository;');
const tail = '  // POST /auth/logout-all';
mustHave(r, tail, 'tail');
const eps = [
  '',
  '  // POST /auth/credentials — صدور اعتبار API (secret خام فقط همین‌جا برمی‌گردد).',
  "  app.post('/auth/credentials', {",
  '    async handler(request, reply) {',
  '      const body = credentialIssueSchema.parse(request.body);',
  '      const caller = userIdOf(request);',
  '      const result = await issueCredentialUseCase(',
  '        { credentialRepository: deps.credentialRepository, idGenerator: deps.idGenerator },',
  '        { userId: caller, type: body.type, label: body.label ?? null },',
  '      );',
  '      return reply.status(201).send({ id: result.credential.id, secret: result.secret });',
  '    },',
  '  });',
  '',
  '  // POST /auth/credentials/verify — بررسی اعتبار یک secret.',
  "  app.post('/auth/credentials/verify', {",
  '    async handler(request, reply) {',
  '      const body = credentialVerifySchema.parse(request.body);',
  '      const result = await verifyCredentialUseCase(',
  '        { credentialRepository: deps.credentialRepository, idGenerator: deps.idGenerator },',
  '        { id: body.id, secret: body.secret },',
  '      );',
  '      return reply.status(200).send(result);',
  '    },',
  '  });',
  '',
  '  // DELETE /auth/credentials/:id — باطل‌سازی اعتبار خود.',
  "  app.delete('/auth/credentials/:id', {",
  '    async handler(request, reply) {',
  '      const { id } = request.params as { id: string };',
  '      const caller = userIdOf(request);',
  '      const credential = await revokeCredentialUseCase(',
  '        { credentialRepository: deps.credentialRepository, idGenerator: deps.idGenerator },',
  '        { id, userId: caller, reason: \'user-revoked\' },',
  '      );',
  '      return reply.status(200).send({ id: credential.id, revokedAt: credential.revokedAt });',
  '    },',
  '  });',
].join(NL);
r = r.replace(tail, eps + NL + NL + '  ' + tail);
// schemas + helper before register fn
const regSig = 'export function registerIdentityRoutes(';
mustHave(r, regSig, 'reg');
const helpers = [
  '/** schema صدور اعتبار. */',
  'const credentialIssueSchema = z.object({',
  '  type: z.enum([CredentialType.ApiKey, CredentialType.Device, CredentialType.Service]),',
  '  label: z.string().max(120).nullable().optional(),',
  '});',
  '',
  '/** schema بررسی اعتبار. */',
  'const credentialVerifySchema = z.object({',
  '  id: z.string().min(1),',
  '  secret: z.string().min(16),',
  '});',
  '',
  '/** شناسه کاربر جاری از هدر موقت x-user-id (تا auth guard کامل). */',
  'function userIdOf(request: { headers: Record<string, unknown> }): string {',
  "  const h = request.headers['x-user-id'];",
  "  if (typeof h !== 'string' || h.length === 0) {",
  "    throw new Error('USER_REQUIRED');",
  '  }',
  '  return h;',
  '}',
  '',
].join(NL);
r = r.replace(regSig, helpers + regSig);
fs.writeFileSync('apps/api/src/contexts/identity/presentation/identity.routes.ts', r);
// 2. routes/index.ts wiring
const P = 'apps/api/src/routes/index.ts';
let w = fs.readFileSync(P, 'utf8');
mustHave(w, "import { InMemoryUserRepository, InMemoryOtpRepository, InMemorySessionRepository } from '../contexts/identity/infrastructure/in-memory.repositories.js';", 'idemem');
w = w.replace("import { InMemoryUserRepository, InMemoryOtpRepository, InMemorySessionRepository } from '../contexts/identity/infrastructure/in-memory.repositories.js';",
  "import { InMemoryUserRepository, InMemoryOtpRepository, InMemorySessionRepository } from '../contexts/identity/infrastructure/in-memory.repositories.js';" + NL +
  "import { InMemoryCredentialRepository } from '../contexts/identity/infrastructure/credential.repository.js';");
mustHave(w, '      smsProvider: new FakeSmsProvider(),', 'sms');
w = w.replace('      smsProvider: new FakeSmsProvider(),', '      smsProvider: new FakeSmsProvider(),' + NL + '      credentialRepository: new InMemoryCredentialRepository(),');
fs.writeFileSync(P, w);
console.log('identity routes + wiring patched');
// 3. domain index export?
console.log('domain-index: ' + fs.readFileSync('apps/api/src/contexts/identity/domain/index.ts', 'utf8').slice(0, 300));
