import fs from 'node:fs';
const NL = String.fromCharCode(10);
console.log('MembershipError: ' + fs.readFileSync('apps/api/src/contexts/memberships/domain/errors.ts', 'utf8').includes('MembershipError'));
let r = fs.readFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
// Deps += roleRepository (optional to keep old tests green)
mustHave(r, '  smsSender: InvitationSmsSender;', 'deps');
r = r.replace('  smsSender: InvitationSmsSender;', '  smsSender: InvitationSmsSender;' + NL + '  roleRepository?: MembershipRoleRepository;');
mustHave(r, "} from '../application/ports.js';", 'ports');
r = r.replace("import { changeMemberRole } from '../application/change-role.js';",
  "import { changeMemberRole } from '../application/change-role.js';" + NL +
  "import { assignScopedRoleUseCase, listScopedRolesUseCase, revokeScopedRoleUseCase } from '../application/membership-roles.js';" + NL +
  "import type { MembershipRoleRepository } from '../application/membership-roles.js';" + NL +
  "import { InMemoryMembershipRoleRepository } from '../infrastructure/membership-role.repository.js';" + NL +
  "import { MEMBERSHIP_ROLES } from '../domain/membership.js';" + NL +
  "import { RoleScopeType } from '../domain/membership-role.js';");
// find last route block end: file ends with register fn close '}' — append before final '}'
const tail = r.lastIndexOf('}');
const eps = [
  '',
  '  // POST /organizations/:id/members/:userId/roles — تخصیص نقش scopeدار.',
  "  app.post('/organizations/:id/members/:userId/roles', async (request, reply) => {",
  '    const params = memberParamsSchema.parse(request.params);',
  '    const body = scopedRoleSchema.parse(request.body);',
  '    requireRoleRepo(deps);',
  '    const assignment = await assignScopedRoleUseCase(',
  '      {',
  '        roleRepository: deps.roleRepository as MembershipRoleRepository,',
  '        membershipRepository: deps.membershipRepository,',
  '        idGenerator: deps.idGenerator,',
  '      },',
  '      {',
  '        organizationId: params.id,',
  '        userId: params.userId,',
  '        roleCode: body.role,',
  '        scopeType: body.scopeType,',
  '        scopeId: body.scopeId ?? null,',
  '        assignedBy: userIdOf(request),',
  '      },',
  '    );',
  '    return reply.status(201).send({ data: assignment });',
  '  });',
  '',
  '  // GET /organizations/:id/members/:userId/roles — فهرست نقش‌های فعال عضو.',
  "  app.get('/organizations/:id/members/:userId/roles', async (request) => {",
  '    const params = memberParamsSchema.parse(request.params);',
  '    requireRoleRepo(deps);',
  '    const items = await listScopedRolesUseCase(',
  '      {',
  '        roleRepository: deps.roleRepository as MembershipRoleRepository,',
  '        membershipRepository: deps.membershipRepository,',
  '        idGenerator: deps.idGenerator,',
  '      },',
  '      { organizationId: params.id, userId: params.userId },',
  '    );',
  '    return { data: items, total: items.length };',
  '  });',
  '',
  '  // DELETE /organizations/:id/members/:userId/roles — لغو تخصیص نقش scopeدار.',
  "  app.delete('/organizations/:id/members/:userId/roles', async (request, reply) => {",
  '    const params = memberParamsSchema.parse(request.params);',
  '    const body = revokeScopedRoleSchema.parse(request.body);',
  '    requireRoleRepo(deps);',
  '    const assignment = await revokeScopedRoleUseCase(',
  '      {',
  '        roleRepository: deps.roleRepository as MembershipRoleRepository,',
  '        membershipRepository: deps.membershipRepository,',
  '        idGenerator: deps.idGenerator,',
  '      },',
  '      { organizationId: params.id, userId: params.userId, roleCode: body.role, scopeType: body.scopeType },',
  '    );',
  '    return reply.status(200).send({ data: assignment });',
  '  });',
].join(NL);
r = r.slice(0, tail) + eps + NL + r.slice(tail);
// schemas + guard before register fn
const regSig = 'export function registerMembershipRoutes(';
mustHave(r, regSig, 'reg');
const helpers = [
  '/** schema تخصیص نقش scopeدار. */',
  'const scopedRoleSchema = z.object({',
  '  role: z.enum(MEMBERSHIP_ROLES as unknown as [string, ...string[]]).transform((v) => v as (typeof MEMBERSHIP_ROLES)[number]),',
  '  scopeType: z.enum([RoleScopeType.Organization, RoleScopeType.Branch, RoleScopeType.Warehouse]).default(RoleScopeType.Organization),',
  '  scopeId: z.string().min(1).nullable().optional(),',
  '});',
  '',
  '/** schema لغو تخصیص نقش. */',
  'const revokeScopedRoleSchema = z.object({',
  '  role: z.enum(MEMBERSHIP_ROLES as unknown as [string, ...string[]]).transform((v) => v as (typeof MEMBERSHIP_ROLES)[number]),',
  '  scopeType: z.enum([RoleScopeType.Organization, RoleScopeType.Branch, RoleScopeType.Warehouse]).default(RoleScopeType.Organization),',
  '});',
  '',
  '/** نگهبان وابستگی اختیاری نقش‌ها (سازگاری با تست‌های قدیمی). */',
  'function requireRoleRepo(deps: { roleRepository?: MembershipRoleRepository }): asserts deps is { roleRepository: MembershipRoleRepository } {',
  '  if (deps.roleRepository === undefined) {',
  '    deps.roleRepository = new InMemoryMembershipRoleRepository();',
  '  }',
  '}',
  '',
].join(NL);
r = r.replace(regSig, helpers + regSig);
fs.writeFileSync('apps/api/src/contexts/memberships/presentation/membership.routes.ts', r);
// wiring: routes/index membershipDeps
const P = 'apps/api/src/routes/index.ts';
let w = fs.readFileSync(P, 'utf8');
mustHave(w, '    smsSender: new FakeInvitationSmsSender(),', 'wire');
w = w.replace('    smsSender: new FakeInvitationSmsSender(),',
  '    smsSender: new FakeInvitationSmsSender(),' + NL +
  '    roleRepository: new InMemoryMembershipRoleRepository(),');
mustHave(w, "import { FakeInvitationSmsSender } from '../contexts/memberships/infrastructure/fake-sms-sender.js';", 'wireimp');
w = w.replace("import { FakeInvitationSmsSender } from '../contexts/memberships/infrastructure/fake-sms-sender.js';",
  "import { FakeInvitationSmsSender } from '../contexts/memberships/infrastructure/fake-sms-sender.js';" + NL +
  "import { InMemoryMembershipRoleRepository } from '../contexts/memberships/infrastructure/membership-role.repository.js';");
fs.writeFileSync(P, w);
console.log('membership routes + wiring patched');
