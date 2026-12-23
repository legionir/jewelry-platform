/**
 * Authorization routes: permission matrix reads and two-person approvals.
 *
 * Interim caller identity: x-role header carries the caller role until the
 * membership/session integration lands (hardening step). The header value
 * is validated against AUTHORIZATION_ROLES on every write call.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { AuthorizationError, InvalidApprovalError } from '../domain/errors.js';
import type { ApprovalStatus } from '../domain/approval.js';
import {
  AUTHORIZATION_ROLES,
  ALL_PERMISSIONS,
  PERMISSIONS_MATRIX,
  permissionsOf,
} from '../domain/permissions.js';
import type { AuthorizationRole } from '../domain/permissions.js';
import type { Clock, IdGenerator, ApprovalRepository } from '../application/ports.js';
import {
  decideApprovalUseCase,
  getMatrixUseCase,
  listApprovalsUseCase,
  requestApprovalUseCase,
} from '../application/authorization.js';
import { getRolePermissionsUseCase, setRolePermissionUseCase } from '../application/role-permissions.js';
import type { RolePermissionRepository } from '../application/role-permissions.js';
import { InMemoryRolePermissionRepository } from '../infrastructure/role-permission.repository.js';
import {
  approvalsQuerySchema,
  decideApprovalSchema,
  requestApprovalSchema,
  roleQuerySchema,
} from './authorization.schemas.js';

export interface AuthorizationRoutesDeps {
  approvals: ApprovalRepository;
  rolePermissions?: RolePermissionRepository;
  /** نقش کاربر در سازمان را از منبع واقعی عضویت resolve می‌کند. */
  roleResolver: (input: {
    organizationId: string;
    userId: string;
  }) => Promise<AuthorizationRole | null>;
  clock: Clock;
  idGenerator: IdGenerator;
}

function orgOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-organization-id'];
  if (typeof h !== 'string') {
    throw new AuthorizationError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  if (h.length === 0) {
    throw new AuthorizationError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return h;
}

/**
 * نقش فراخوان از عضویت واقعی او در سازمان خوانده می‌شود؛ هدر x-role دیگر
 * منبع هویت نیست. کاربر بدون عضویت فعال ۴۰۳ می‌گیرد.
 */
async function roleOf(
  request: { user?: { id: string } | null; headers: Record<string, unknown> },
  organizationId: string,
  deps: AuthorizationRoutesDeps,
): Promise<AuthorizationRole> {
  const userId = request.user?.id;
  if (typeof userId !== 'string' || userId.length === 0) {
    throw new AuthorizationError('UNAUTHENTICATED', 'کاربر احرازشده الزامی است.', 401);
  }
  const role = await deps.roleResolver({ organizationId, userId });
  if (role === null) {
    throw new AuthorizationError('FORBIDDEN', 'کاربر عضو این سازمان نیست.', 403);
  }
  const known = AUTHORIZATION_ROLES.indexOf(role) >= 0;
  if (known === false) {
    throw new AuthorizationError('INVALID_ROLE', 'نقش نامعتبر است.', 403);
  }
  return role;
}

/** schema بدنه override نقش. */
const rolePermissionBodySchema = z.object({
  permissionCode: z.enum(ALL_PERMISSIONS as unknown as [string, ...string[]]).transform((v) => v as (typeof ALL_PERMISSIONS)[number]),
  resourceScope: z.string().min(1).max(64).default('organization'),
  effect: z.enum(['allow', 'deny']).default('allow'),
});

/** اعتبارسنجی نقش مسیر. */
function assertKnownRole(role: string): asserts role is AuthorizationRole {
  if ((AUTHORIZATION_ROLES as readonly string[]).indexOf(role) < 0) {
    throw new AuthorizationError('INVALID_ROLE', 'نقش نامعتبر است.', 400);
  }
}

/** مخزن نگاشت با fallback سازگار با تست‌های قدیمی. */
function roleRepoOf(deps: { rolePermissions?: RolePermissionRepository }): RolePermissionRepository {
  if (deps.rolePermissions === undefined) {
    deps.rolePermissions = new InMemoryRolePermissionRepository();
  }
  return deps.rolePermissions;
}
export function registerAuthorizationRoutes(app: FastifyInstance, deps: AuthorizationRoutesDeps): void {
  const ctx = { approvals: deps.approvals, clock: deps.clock, idGenerator: deps.idGenerator };

  app.get('/auth/permissions', async (request) => {
    const q = roleQuerySchema.parse(request.query);
    const known = AUTHORIZATION_ROLES.indexOf(q.role as AuthorizationRole) >= 0;
    if (known === false) {
      throw new InvalidApprovalError('نقش شناخته‌شده نیست: ' + q.role, 400);
    }
    return { data: permissionsOf(q.role as AuthorizationRole) };
  });

  app.get('/auth/matrix', async () => {
    return { data: getMatrixUseCase() };
  });

  app.post('/auth/approvals', async (request, reply) => {
    const organizationId = orgOf(request);
    const requesterRole = await roleOf(request, organizationId, deps);
    const body = requestApprovalSchema.parse(request.body);
    const approval = await requestApprovalUseCase(ctx, {
      organizationId,
      action: body.action as 'tenant:suspend' | 'tenant:reactivate' | 'provider:status' | 'outbox:replay' | 'ledger:adjust',
      payload: body.payload ?? {},
      requesterRole,
      requestedBy: body.requestedBy,
    });
    reply.code(201);
    return { data: approval };
  });

  app.get('/auth/approvals', async (request) => {
    const organizationId = orgOf(request);
    const q = approvalsQuerySchema.parse(request.query);
    const items = await listApprovalsUseCase(ctx, organizationId, q.status as ApprovalStatus | undefined);
    const page = sliceList(items, q);
    return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
  });

  app.post('/auth/approvals/:id/decide', async (request) => {
    const organizationId = orgOf(request);
    const deciderRole = await roleOf(request, organizationId, deps);
    const params = request.params as { id: string };
    const body = decideApprovalSchema.parse(request.body);
    const approval = await decideApprovalUseCase(ctx, {
      organizationId,
      approvalId: params.id,
      deciderRole,
      decidedBy: body.decidedBy,
      decision: body.decision,
      reason: body.reason ?? null,
    });
    return { data: approval };
  });

  app.get('/auth/roles', async () => {
    return { data: AUTHORIZATION_ROLES, matrix: PERMISSIONS_MATRIX };
  });

  // GET /auth/roles/:role/permissions — مجوزهای اثرگذار نقش (seed + override سازمان).
  app.get('/auth/roles/:role/permissions', async (request) => {
    const { role } = request.params as { role: string };
    assertKnownRole(role);
    const result = await getRolePermissionsUseCase(
      { rolePermissionRepository: roleRepoOf(deps), idGenerator: deps.idGenerator },
      { organizationId: orgOf(request), roleCode: role as AuthorizationRole },
    );
    return { data: result };
  });

  // PUT /auth/roles/:role/permissions — ثبت override سازمانی (به‌جز مجوزهای خطرناک پلتفرم).
  app.put('/auth/roles/:role/permissions', async (request, reply) => {
    const { role } = request.params as { role: string };
    assertKnownRole(role);
    const body = rolePermissionBodySchema.parse(request.body);
    const override = await setRolePermissionUseCase(
      { rolePermissionRepository: roleRepoOf(deps), idGenerator: deps.idGenerator },
      {
        organizationId: orgOf(request),
        roleCode: role as AuthorizationRole,
        permissionCode: body.permissionCode,
        resourceScope: body.resourceScope,
        effect: body.effect,
      },
    );
    return reply.status(200).send({ data: override });
  });
}
