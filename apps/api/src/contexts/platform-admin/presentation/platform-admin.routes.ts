/**
 * Platform-admin routes: tenants, support, providers, outbox replay, audit.
 * Write/admin endpoints require the platform key (x-platform-key). The
 * PERMISSIONS_MATRIX RBAC (authorization context, P13.17) is available for
 * reads via /auth/*; enforcement wiring on these write endpoints is staged
 * for the hardening step so existing platform-key behavior is unchanged.
 */
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { PlatformAdminError } from '../domain/errors.js';
import type { Clock, IdGenerator, OutboxAccess, ProviderProbe, ProviderRepository, AdminAuditRepository, SupportRepository, TenantRepository } from '../application/ports.js';
import type { ProviderKind } from '../domain/provider.js';
import { assertProviderKind, checkProviderUseCase, getProvidersUseCase, getTenantUseCase, listTenantsUseCase, noteTicketUseCase, openTicketUseCase, reactivateTenantUseCase, replayOutboxUseCase, resolveTicketUseCase, setProviderStatusUseCase, suspendTenantUseCase, syncTenantUseCase } from '../application/platform-admin.js';
import { auditQuerySchema, noteTicketSchema, openTicketSchema, replayOutboxSchema, resolveTicketSchema, setProviderStatusSchema, suspendTenantSchema, syncTenantSchema, tenantListQuerySchema } from './platform-admin.schemas.js';

export interface PlatformAdminRoutesDeps {
  tenants: TenantRepository;
  support: SupportRepository;
  providers: ProviderRepository;
  audit: AdminAuditRepository;
  outbox: OutboxAccess;
  probes: Partial<Record<ProviderKind, ProviderProbe>>;
  clock: Clock;
  idGenerator: IdGenerator;
  platformKey: string;
}

function orgOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-organization-id'];
  if (typeof h !== 'string' || h.length === 0) {
    throw new PlatformAdminError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return h;
}

function sameKey(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function requirePlatform(request: { headers: Record<string, unknown> }, platformKey: string): string {
  // fail-closed: اگر کلید پلتفرم پیکربندی نشده باشد، هیچ درخواستی مجاز نیست.
  if (platformKey.length === 0) {
    throw new PlatformAdminError('PLATFORM_NOT_CONFIGURED', 'کلید پلتفرم پیکربندی نشده است.', 503);
  }
  const actor = orgOf(request);
  const key = request.headers['x-platform-key'];
  if (typeof key !== 'string' || !sameKey(key, platformKey)) {
    throw new PlatformAdminError('PLATFORM_FORBIDDEN', 'کلید پلتفرم نامعتبر است.', 403);
  }
  return actor;
}

export function registerPlatformAdminRoutes(app: FastifyInstance, deps: PlatformAdminRoutesDeps): void {
  const ctx = {
    tenants: deps.tenants, support: deps.support, providers: deps.providers,
    audit: deps.audit, outbox: deps.outbox, probes: deps.probes,
    clock: deps.clock, idGenerator: deps.idGenerator,
  };

  app.post('/admin/tenants/sync', async (request) => {
    const actor = requirePlatform(request, deps.platformKey);
    const body = syncTenantSchema.parse(request.body);
    const record = await syncTenantUseCase(ctx, {
      actorOrg: actor, organizationId: body.organizationId,
      name: body.name, planCode: body.planCode ?? null,
    });
    return { data: record };
  });

  app.get('/admin/tenants', async (request) => {
    requirePlatform(request, deps.platformKey);
    const q = tenantListQuerySchema.parse(request.query);
    const items = await listTenantsUseCase(ctx, q.status);
    const offset = q.offset ?? 0;
    const limit = q.limit ?? 100;
    return { data: items.slice(offset, offset + limit), total: items.length };
  });

  app.get('/admin/tenants/:id', async (request) => {
    const { id } = request.params as { id: string };
    requirePlatform(request, deps.platformKey);
    return { data: await getTenantUseCase(ctx, id) };
  });

  app.post('/admin/tenants/:id/suspend', async (request) => {
    const actor = requirePlatform(request, deps.platformKey);
    const { id } = request.params as { id: string };
    const body = suspendTenantSchema.parse(request.body);
    const record = await suspendTenantUseCase(ctx, { actorOrg: actor, organizationId: id, reason: body.reason });
    return { data: record };
  });

  app.post('/admin/tenants/:id/reactivate', async (request) => {
    const actor = requirePlatform(request, deps.platformKey);
    const { id } = request.params as { id: string };
    const record = await reactivateTenantUseCase(ctx, { actorOrg: actor, organizationId: id });
    return { data: record };
  });

  app.post('/admin/support/tickets', async (request, reply) => {
    const body = openTicketSchema.parse(request.body);
    const ticket = await openTicketUseCase(ctx, {
      organizationId: orgOf(request), subject: body.subject,
      message: body.message, priority: body.priority ?? null,
    });
    reply.code(201);
    return { data: ticket };
  });

  app.get('/admin/support/tickets', async (request) => {
    const items = await deps.support.listByOrg(orgOf(request));
    return { data: items, total: items.length };
  });

  app.get('/admin/support/tickets/:id', async (request) => {
    const { id } = request.params as { id: string };
    const ticket = await deps.support.findById(id);
    if (ticket === null || ticket.organizationId !== orgOf(request)) {
      throw new PlatformAdminError('SUPPORT_TICKET_NOT_FOUND', 'تیکت یافت نشد: ' + id, 404);
    }
    return { data: ticket };
  });

  app.post('/admin/support/tickets/:id/notes', async (request) => {
    const { id } = request.params as { id: string };
    const body = noteTicketSchema.parse(request.body);
    const caller = orgOf(request);
    const existing = await deps.support.findById(id);
    if (existing === null) {
      throw new PlatformAdminError('SUPPORT_TICKET_NOT_FOUND', 'تیکت یافت نشد: ' + id, 404);
    }
    const key = request.headers['x-platform-key'];
    const ownerOrg = key === deps.platformKey ? existing.organizationId : caller;
    const ticket = await noteTicketUseCase(ctx, {
      actorOrg: caller, organizationId: ownerOrg, ticketId: id, message: body.message,
    });
    return { data: ticket };
  });

  app.post('/admin/support/tickets/:id/resolve', async (request) => {
    const { id } = request.params as { id: string };
    const body = resolveTicketSchema.parse(request.body);
    const caller = orgOf(request);
    const existing = await deps.support.findById(id);
    if (existing === null) {
      throw new PlatformAdminError('SUPPORT_TICKET_NOT_FOUND', 'تیکت یافت نشد: ' + id, 404);
    }
    const key = request.headers['x-platform-key'];
    const ownerOrg = key === deps.platformKey ? existing.organizationId : caller;
    const ticket = await resolveTicketUseCase(ctx, {
      actorOrg: caller, organizationId: ownerOrg, ticketId: id, resolution: body.resolution,
    });
    return { data: ticket };
  });

  app.get('/admin/providers', async (request) => {
    requirePlatform(request, deps.platformKey);
    return { data: await getProvidersUseCase(ctx) };
  });

  app.post('/admin/providers/:kind/status', async (request) => {
    const actor = requirePlatform(request, deps.platformKey);
    const { kind } = request.params as { kind: string };
    const body = setProviderStatusSchema.parse(request.body);
    const record = await setProviderStatusUseCase(ctx, {
      actorOrg: actor, kind: assertProviderKind(kind),
      status: body.status, message: body.message ?? null,
    });
    return { data: record };
  });

  app.post('/admin/providers/:kind/check', async (request) => {
    const actor = requirePlatform(request, deps.platformKey);
    const { kind } = request.params as { kind: string };
    const record = await checkProviderUseCase(ctx, { actorOrg: actor, kind: assertProviderKind(kind) });
    return { data: record };
  });

  app.post('/admin/outbox/replay', async (request) => {
    const actor = requirePlatform(request, deps.platformKey);
    const body = replayOutboxSchema.parse(request.body);
    const results = await replayOutboxUseCase(ctx, { actorOrg: actor, ids: body.ids });
    return { data: results, total: results.length };
  });

  app.get('/admin/audit', async (request) => {
    requirePlatform(request, deps.platformKey);
    const q = auditQuerySchema.parse(request.query);
    const items = await deps.audit.list({ actorOrg: q.actorOrg, action: q.action, limit: q.limit });
    return { data: items, total: items.length };
  });
}
