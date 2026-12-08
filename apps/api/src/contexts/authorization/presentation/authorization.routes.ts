/**
 * Authorization routes: permission matrix reads and two-person approvals.
 *
 * Interim caller identity: x-role header carries the caller role until the
 * membership/session integration lands (hardening step). The header value
 * is validated against AUTHORIZATION_ROLES on every write call.
 */
import type { FastifyInstance } from 'fastify';
import { AuthorizationError, InvalidApprovalError } from '../domain/errors.js';
import type { ApprovalStatus } from '../domain/approval.js';
import {
  AUTHORIZATION_ROLES,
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
import {
  approvalsQuerySchema,
  decideApprovalSchema,
  requestApprovalSchema,
  roleQuerySchema,
} from './authorization.schemas.js';

export interface AuthorizationRoutesDeps {
  approvals: ApprovalRepository;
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

function roleOf(request: { headers: Record<string, unknown> }): AuthorizationRole {
  const h = request.headers['x-role'];
  if (typeof h !== 'string') {
    throw new InvalidApprovalError('هدر x-role معتبر نیست (موقت: owner|admin|manager|accountant|warehouse|viewer).', 400);
  }
  const known = AUTHORIZATION_ROLES.indexOf(h as AuthorizationRole) >= 0;
  if (known === false) {
    throw new InvalidApprovalError('هدر x-role معتبر نیست (موقت: owner|admin|manager|accountant|warehouse|viewer).', 400);
  }
  return h as AuthorizationRole;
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
    const requesterRole = roleOf(request);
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
    return { data: items, total: items.length };
  });

  app.post('/auth/approvals/:id/decide', async (request) => {
    const organizationId = orgOf(request);
    const deciderRole = roleOf(request);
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
}
