import fs from 'node:fs';
const NL = String.fromCharCode(10);
let r = fs.readFileSync('apps/api/src/contexts/authorization/presentation/authorization.routes.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
console.log('has zod direct: ' + r.includes("from 'zod'"));
// Deps
mustHave(r, '  approvals: ApprovalRepository;', 'deps');
r = r.replace('  approvals: ApprovalRepository;', '  approvals: ApprovalRepository;' + NL + '  rolePermissions?: RolePermissionRepository;');
// imports
mustHave(r, "} from '../application/authorization.js';", 'appimp');
r = r.replace("} from '../application/authorization.js';",
  "} from '../application/authorization.js';" + NL +
  "import { getRolePermissionsUseCase, setRolePermissionUseCase } from '../application/role-permissions.js';" + NL +
  "import type { RolePermissionRepository } from '../application/role-permissions.js';" + NL +
  "import { InMemoryRolePermissionRepository } from '../infrastructure/role-permission.repository.js';");
// endpoints before final close of register fn
const tail = r.lastIndexOf('}');
const eps = [
  '',
  '  // GET /auth/roles/:role/permissions — مجوزهای اثرگذار نقش (seed + override سازمان).',
  "  app.get('/auth/roles/:role/permissions', async (request) => {",
  '    const { role } = request.params as { role: string };',
  '    assertKnownRole(role);',
  '    const result = await getRolePermissionsUseCase(',
  '      { rolePermissionRepository: roleRepoOf(deps), idGenerator: deps.idGenerator },',
  '      { organizationId: orgOf(request), roleCode: role as AuthorizationRole },',
  '    );',
  '    return { data: result };',
  '  });',
  '',
  '  // PUT /auth/roles/:role/permissions — ثبت override سازمانی (به‌جز مجوزهای خطرناک پلتفرم).',
  "  app.put('/auth/roles/:role/permissions', async (request, reply) => {",
  '    const { role } = request.params as { role: string };',
  '    assertKnownRole(role);',
  '    const body = rolePermissionBodySchema.parse(request.body);',
  '    const override = await setRolePermissionUseCase(',
  '      { rolePermissionRepository: roleRepoOf(deps), idGenerator: deps.idGenerator },',
  '      {',
  '        organizationId: orgOf(request),',
  '        roleCode: role as AuthorizationRole,',
  '        permissionCode: body.permissionCode,',
  '        resourceScope: body.resourceScope,',
  '        effect: body.effect,',
  '      },',
  '    );',
  '    return reply.status(200).send({ data: override });',
  '  });',
].join(NL);
r = r.slice(0, tail) + eps + NL + r.slice(tail);
// helpers before register fn
const regSig = 'export function registerAuthorizationRoutes(';
mustHave(r, regSig, 'reg');
const helpers = [
  '/** اعتبارسنجی نقش مسیر. */',
  'function assertKnownRole(role: string): asserts role is AuthorizationRole {',
  '  if ((AUTHORIZATION_ROLES as readonly string[]).indexOf(role) < 0) {',
  "    throw new AuthorizationError('INVALID_ROLE', 'نقش نامعتبر است.', 400);",
  '  }',
  '}',
  '',
  '/** مخزن نگاشت با fallback سازگار با تست‌های قدیمی. */',
  'function roleRepoOf(deps: { rolePermissions?: RolePermissionRepository }): RolePermissionRepository {',
  '  if (deps.rolePermissions === undefined) {',
  '    deps.rolePermissions = new InMemoryRolePermissionRepository();',
  '  }',
  '  return deps.rolePermissions;',
  '}',
  '',
].join(NL);
r = r.replace(regSig, helpers + regSig);
// body schema: needs zod + ALL_PERMISSIONS import
if (!r.includes("from 'zod'")) {
  mustHave(r, "import type { FastifyInstance } from 'fastify';", 'ff');
  r = r.replace("import type { FastifyInstance } from 'fastify';",
    "import type { FastifyInstance } from 'fastify';" + NL + "import { z } from 'zod';");
}
mustHave(r, "import {" + NL + "  AUTHORIZATION_ROLES,", 'permimp');
r = r.replace('  PERMISSIONS_MATRIX,' + NL + '  permissionsOf,' + NL + '} from', '  ALL_PERMISSIONS,' + NL + '  PERMISSIONS_MATRIX,' + NL + '  permissionsOf,' + NL + '} from');
// add schema const near body schema area: before assertKnownRole
r = r.replace('/** اعتبارسنجی نقش مسیر. */',
  '/** schema بدنه override نقش. */' + NL +
  'const rolePermissionBodySchema = z.object({' + NL +
  '  permissionCode: z.enum(ALL_PERMISSIONS as unknown as [string, ...string[]]).transform((v) => v as (typeof ALL_PERMISSIONS)[number]),' + NL +
  "  resourceScope: z.string().min(1).max(64).default('organization')," + NL +
  "  effect: z.enum(['allow', 'deny']).default('allow')," + NL +
  '});' + NL + NL +
  '/** اعتبارسنجی نقش مسیر. */');
fs.writeFileSync('apps/api/src/contexts/authorization/presentation/authorization.routes.ts', r);
// wiring in routes/index
const P = 'apps/api/src/routes/index.ts';
let w = fs.readFileSync(P, 'utf8');
mustHave(w, '  registerAuthorizationRoutes(app, authorizationDeps);', 'wirecall');
console.log('routes patched (wiring deferred: check deps var name)');
const i = w.indexOf('authorizationDeps');
console.log(w.slice(Math.max(0, i - 600), i + 300));
