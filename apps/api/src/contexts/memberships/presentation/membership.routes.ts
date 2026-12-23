/**
 * Memberships context — routeهای Fastify (اعضا، دعوت‌ها، نقش‌ها).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 *
 * احراز هویت: شناسه کاربر جاری از هدر `x-user-id` خوانده می‌شود (در فاز P3.10
 * با auth guard واقعی جایگزین می‌شود).
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { MembershipRole } from '../domain/membership.js';
import { UnauthorizedError } from '../../shared/domain/errors.js';
import { inviteMember } from '../application/invite-member.js';
import { acceptInvitation } from '../application/accept-invitation.js';
import { revokeInvitation } from '../application/revoke-invitation.js';
import { listInvitations } from '../application/list-invitations.js';
import { listMembers } from '../application/list-members.js';
import { changeMemberRole } from '../application/change-role.js';
import { assignScopedRoleUseCase, listScopedRolesUseCase, revokeScopedRoleUseCase } from '../application/membership-roles.js';
import type { MembershipRoleRepository } from '../application/membership-roles.js';
import { InMemoryMembershipRoleRepository } from '../infrastructure/membership-role.repository.js';
import { MEMBERSHIP_ROLES } from '../domain/membership.js';
import { RoleScopeType } from '../domain/membership-role.js';
import { removeMember } from '../application/remove-member.js';
import type {
  Clock,
  IdGenerator,
  InvitationRepository,
  InvitationSmsSender,
  MembershipRepository,
  UserDirectory,
} from '../application/ports.js';

/** schema پارامترهای مسیر سازمان. */
const organizationParamsSchema = z.object({
  id: z.string().min(1),
});

/** schema پارامترهای مسیر عضو. */
const memberParamsSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
});

/** schema پارامترهای مسیر دعوت. */
const invitationParamsSchema = z.object({
  id: z.string().min(1),
});

/** schema ورودی دعوت عضو. */
const inviteMemberSchema = z.object({
  phone: z.string().min(10).max(20),
  role: z.enum([
    MembershipRole.Admin,
    MembershipRole.Manager,
    MembershipRole.Accountant,
    MembershipRole.Warehouse,
    MembershipRole.Viewer,
  ]),
});

/** schema ورودی پذیرش دعوت. */
const acceptInvitationSchema = z.object({
  token: z.string().min(16).max(200),
});

/** schema ورودی تغییر نقش. */
const changeRoleSchema = z.object({
  role: z.enum([
    MembershipRole.Admin,
    MembershipRole.Manager,
    MembershipRole.Accountant,
    MembershipRole.Warehouse,
    MembershipRole.Viewer,
  ]),
});

/** وابستگی‌های تزریق‌شونده به routeهای memberships. */
export interface MembershipRoutesDeps {
  membershipRepository: MembershipRepository;
  invitationRepository: InvitationRepository;
  userDirectory: UserDirectory;
  smsSender: InvitationSmsSender;
  roleRepository?: MembershipRoleRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** استخراج شناسه کاربر جاری: اولویت با کاربر احرازشده از توکن، سپس هدر (تست). */
function currentUserId(request: {
  user?: { id: string } | null;
  headers: Record<string, unknown>;
}): string {
  const raw =
    request.user !== undefined
      ? (request.user?.id ?? '')
      : request.headers['x-user-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('کاربر احرازشده الزامی است.');
  }
  return raw;
}

/** ثبت routeهای memberships روی instance. */
/** schema تخصیص نقش scopeدار. */
const scopedRoleSchema = z.object({
  role: z.enum(MEMBERSHIP_ROLES as unknown as [string, ...string[]]).transform((v) => v as (typeof MEMBERSHIP_ROLES)[number]),
  scopeType: z.enum([RoleScopeType.Organization, RoleScopeType.Branch, RoleScopeType.Warehouse]).default(RoleScopeType.Organization),
  scopeId: z.string().min(1).nullable().optional(),
});

/** schema لغو تخصیص نقش. */
const revokeScopedRoleSchema = z.object({
  role: z.enum(MEMBERSHIP_ROLES as unknown as [string, ...string[]]).transform((v) => v as (typeof MEMBERSHIP_ROLES)[number]),
  scopeType: z.enum([RoleScopeType.Organization, RoleScopeType.Branch, RoleScopeType.Warehouse]).default(RoleScopeType.Organization),
});

/** نگهبان وابستگی اختیاری نقش‌ها (سازگاری با تست‌های قدیمی). */
function requireRoleRepo(deps: { roleRepository?: MembershipRoleRepository }): asserts deps is { roleRepository: MembershipRoleRepository } {
  if (deps.roleRepository === undefined) {
    deps.roleRepository = new InMemoryMembershipRoleRepository();
  }
}
export function registerMembershipRoutes(
  app: FastifyInstance,
  deps: MembershipRoutesDeps,
): void {
  // POST /organizations/:id/invitations — دعوت عضو جدید.
  app.post('/organizations/:id/invitations', async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    const body = inviteMemberSchema.parse(request.body);
    const result = await inviteMember(
      {
        membershipRepository: deps.membershipRepository,
        invitationRepository: deps.invitationRepository,
        userDirectory: deps.userDirectory,
        smsSender: deps.smsSender,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId: params.id,
        requesterUserId: currentUserId(request),
        phone: body.phone,
        role: body.role,
      },
    );
    return reply.status(201).send({
      invitationId: result.invitationId,
      organizationId: result.organizationId,
      phone: result.phone,
      role: result.role,
      expiresAt: result.expiresAt.toISOString(),
      token: result.token,
    });
  });

  // GET /organizations/:id/invitations — فهرست دعوت‌ها.
  app.get('/organizations/:id/invitations', async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    const query = z
      .object({
        pendingOnly: z.enum(['true', 'false']).optional(),
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const result = await listInvitations(
      {
        membershipRepository: deps.membershipRepository,
        invitationRepository: deps.invitationRepository,
        clock: deps.clock,
      },
      {
        organizationId: params.id,
        requesterUserId: currentUserId(request),
        ...(query.pendingOnly !== undefined
          ? { pendingOnly: query.pendingOnly === 'true' }
          : {}),
      },
    );
    const serialized = result.items.map((item) => ({
      ...item,
      expiresAt: item.expiresAt.toISOString(),
      acceptedAt: item.acceptedAt === null ? null : item.acceptedAt.toISOString(),
      revokedAt: item.revokedAt === null ? null : item.revokedAt.toISOString(),
      createdAt: item.createdAt.toISOString(),
    }));
    const page = sliceList(serialized, query);
    return reply.status(200).send({
      items: page.items,
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    });
  });

  // POST /invitations/accept — پذیرش دعوت با توکن.
  app.post('/invitations/accept', async (request, reply) => {
    const body = acceptInvitationSchema.parse(request.body);
    const result = await acceptInvitation(
      {
        membershipRepository: deps.membershipRepository,
        invitationRepository: deps.invitationRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      { token: body.token, userId: currentUserId(request) },
    );
    return reply.status(201).send({
      membershipId: result.membershipId,
      organizationId: result.organizationId,
      role: result.role,
    });
  });

  // DELETE /invitations/:id — باطل کردن دعوت.
  app.delete('/invitations/:id', async (request, reply) => {
    const params = invitationParamsSchema.parse(request.params);
    const query = organizationParamsSchema.parse(request.query);
    const result = await revokeInvitation(
      {
        membershipRepository: deps.membershipRepository,
        invitationRepository: deps.invitationRepository,
        clock: deps.clock,
      },
      {
        organizationId: query.id,
        requesterUserId: currentUserId(request),
        invitationId: params.id,
      },
    );
    return reply.status(200).send({
      invitationId: result.invitationId,
      revoked: result.revoked,
    });
  });

  // GET /organizations/:id/members — فهرست اعضا.
  app.get('/organizations/:id/members', async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    const query = z
      .object({
        includeRemoved: z.enum(['true', 'false']).optional(),
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const result = await listMembers(
      { membershipRepository: deps.membershipRepository },
      {
        organizationId: params.id,
        requesterUserId: currentUserId(request),
        ...(query.includeRemoved !== undefined
          ? { includeRemoved: query.includeRemoved === 'true' }
          : {}),
      },
    );
    const serialized = result.items.map((item) => ({
      ...item,
      acceptedAt: item.acceptedAt === null ? null : item.acceptedAt.toISOString(),
      createdAt: item.createdAt.toISOString(),
    }));
    const page = sliceList(serialized, query);
    return reply.status(200).send({
      items: page.items,
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    });
  });

  // PATCH /organizations/:id/members/:userId/role — تغییر نقش عضو.
  app.patch('/organizations/:id/members/:userId/role', async (request, reply) => {
    const params = memberParamsSchema.parse(request.params);
    const body = changeRoleSchema.parse(request.body);
    const result = await changeMemberRole(
      { membershipRepository: deps.membershipRepository, clock: deps.clock },
      {
        organizationId: params.id,
        requesterUserId: currentUserId(request),
        targetUserId: params.userId,
        role: body.role,
      },
    );
    return reply.status(200).send({
      membershipId: result.membershipId,
      userId: result.userId,
      role: result.role,
    });
  });

  // DELETE /organizations/:id/members/:userId — حذف عضو.
  app.delete('/organizations/:id/members/:userId', async (request, reply) => {
    const params = memberParamsSchema.parse(request.params);
    const result = await removeMember(
      { membershipRepository: deps.membershipRepository, clock: deps.clock },
      {
        organizationId: params.id,
        requesterUserId: currentUserId(request),
        targetUserId: params.userId,
      },
    );
    return reply.status(200).send({
      membershipId: result.membershipId,
      userId: result.userId,
      status: result.status,
    });
  });

  // POST /organizations/:id/members/:userId/roles — تخصیص نقش scopeدار.
  app.post('/organizations/:id/members/:userId/roles', async (request, reply) => {
    const params = memberParamsSchema.parse(request.params);
    const body = scopedRoleSchema.parse(request.body);
    requireRoleRepo(deps);
    const assignment = await assignScopedRoleUseCase(
      {
        roleRepository: deps.roleRepository as MembershipRoleRepository,
        membershipRepository: deps.membershipRepository,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId: params.id,
        userId: params.userId,
        roleCode: body.role,
        scopeType: body.scopeType,
        scopeId: body.scopeId ?? null,
        assignedBy: currentUserId(request),
      },
    );
    return reply.status(201).send({ data: assignment });
  });

  // GET /organizations/:id/members/:userId/roles — فهرست نقش‌های فعال عضو.
  app.get('/organizations/:id/members/:userId/roles', async (request) => {
    const params = memberParamsSchema.parse(request.params);
    requireRoleRepo(deps);
    const items = await listScopedRolesUseCase(
      {
        roleRepository: deps.roleRepository as MembershipRoleRepository,
        membershipRepository: deps.membershipRepository,
        idGenerator: deps.idGenerator,
      },
      { organizationId: params.id, userId: params.userId },
    );
    return { data: items, total: items.length };
  });

  // DELETE /organizations/:id/members/:userId/roles — لغو تخصیص نقش scopeدار.
  app.delete('/organizations/:id/members/:userId/roles', async (request, reply) => {
    const params = memberParamsSchema.parse(request.params);
    const body = revokeScopedRoleSchema.parse(request.body);
    requireRoleRepo(deps);
    const assignment = await revokeScopedRoleUseCase(
      {
        roleRepository: deps.roleRepository as MembershipRoleRepository,
        membershipRepository: deps.membershipRepository,
        idGenerator: deps.idGenerator,
      },
      { organizationId: params.id, userId: params.userId, roleCode: body.role, scopeType: body.scopeType },
    );
    return reply.status(200).send({ data: assignment });
  });

  // GET /me/memberships — سازمان‌های کاربر جاری (برای انتخاب سازمان پس از ورود).
  app.get('/me/memberships', async (request) => {
    const userId = currentUserId(request);
    const memberships =
      deps.membershipRepository.listByUser !== undefined
        ? await deps.membershipRepository.listByUser(userId)
        : [];
    const active = memberships.filter((m) => m.status === 'active');
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const page = sliceList(
      active.map((m) => ({
        organizationId: m.organizationId,
        role: m.role,
        status: m.status,
      })),
      query,
    );
    return {
      data: page.items,
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    };
  });
}
