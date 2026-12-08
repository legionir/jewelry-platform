/** Platform-admin use cases. */
import { createAdminAuditEntry } from '../domain/admin-audit.js';
import { defaultProviderRecord, isProviderKind, recordProbeResult, setManualProviderStatus } from '../domain/provider.js';
import type { ProviderKind, ProviderStatus } from '../domain/provider.js';
import { noteSupportTicket, openSupportTicket, resolveSupportTicket } from '../domain/support.js';
import { reactivateTenant, suspendTenant, upsertTenant } from '../domain/tenant.js';
import type { TenantStatus } from '../domain/tenant.js';
import { InvalidProviderError, SupportTicketNotFoundError, TenantNotFoundError } from '../domain/errors.js';
import type { AdminAuditRepository, Clock, IdGenerator, OutboxAccess, ProviderProbe, ProviderRepository, SupportRepository, TenantRepository } from './ports.js';

export interface PlatformAdminDeps {
  tenants: TenantRepository;
  support: SupportRepository;
  providers: ProviderRepository;
  audit: AdminAuditRepository;
  outbox: OutboxAccess;
  probes: Partial<Record<ProviderKind, ProviderProbe>>;
  clock: Clock;
  idGenerator: IdGenerator;
}

async function recordAudit(deps: PlatformAdminDeps, input: {
  actorOrg: string; action: string; target?: string | null; detail?: string | null;
}): Promise<void> {
  await deps.audit.append(createAdminAuditEntry({
    id: deps.idGenerator.generate(), actorOrg: input.actorOrg,
    action: input.action, target: input.target ?? null,
    detail: input.detail ?? null, now: deps.clock.now(),
  }));
}

export async function syncTenantUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; organizationId: string; name: string; planCode?: string | null;
}) {
  const record = upsertTenant({
    organizationId: input.organizationId, name: input.name,
    planCode: input.planCode ?? null, now: deps.clock.now(),
  });
  const saved = await deps.tenants.upsert(record);
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'tenant.sync', target: saved.organizationId });
  return saved;
}

export async function listTenantsUseCase(deps: PlatformAdminDeps, status?: TenantStatus | undefined) {
  return deps.tenants.list(status);
}

export async function getTenantUseCase(deps: PlatformAdminDeps, organizationId: string) {
  const record = await deps.tenants.findById(organizationId);
  if (record === null) throw new TenantNotFoundError(organizationId);
  return record;
}

export async function suspendTenantUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; organizationId: string; reason: string;
}) {
  const record = await getTenantUseCase(deps, input.organizationId);
  suspendTenant(record, { reason: input.reason, now: deps.clock.now() });
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'tenant.suspend', target: record.organizationId, detail: input.reason });
  return record;
}

export async function reactivateTenantUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; organizationId: string;
}) {
  const record = await getTenantUseCase(deps, input.organizationId);
  reactivateTenant(record, deps.clock.now());
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'tenant.reactivate', target: record.organizationId });
  return record;
}

export async function openTicketUseCase(deps: PlatformAdminDeps, input: {
  organizationId: string; subject: string; message: string; priority?: string | null;
}) {
  const ticket = openSupportTicket({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    subject: input.subject, message: input.message,
    priority: input.priority ?? null, now: deps.clock.now(),
  });
  const saved = await deps.support.create(ticket);
  await recordAudit(deps, { actorOrg: input.organizationId, action: 'support.open', target: saved.id });
  return saved;
}

export async function noteTicketUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; organizationId: string; ticketId: string; message: string;
}) {
  const ticket = await deps.support.findById(input.ticketId);
  if (ticket === null || ticket.organizationId !== input.organizationId) {
    throw new SupportTicketNotFoundError(input.ticketId);
  }
  noteSupportTicket(ticket, { actorOrg: input.actorOrg, message: input.message, now: deps.clock.now() });
  await deps.support.update(ticket);
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'support.note', target: ticket.id });
  return ticket;
}

export async function resolveTicketUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; organizationId: string; ticketId: string; resolution: string;
}) {
  const ticket = await deps.support.findById(input.ticketId);
  if (ticket === null || ticket.organizationId !== input.organizationId) {
    throw new SupportTicketNotFoundError(input.ticketId);
  }
  resolveSupportTicket(ticket, { actorOrg: input.actorOrg, resolution: input.resolution, now: deps.clock.now() });
  await deps.support.update(ticket);
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'support.resolve', target: ticket.id });
  return ticket;
}

export async function getProvidersUseCase(deps: PlatformAdminDeps) {
  return deps.providers.list();
}

export async function setProviderStatusUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; kind: ProviderKind; status: ProviderStatus; message?: string | null;
}) {
  let record = await deps.providers.get(input.kind);
  if (record === null) record = defaultProviderRecord(input.kind, deps.clock.now());
  setManualProviderStatus(record, { status: input.status, message: input.message ?? null, now: deps.clock.now() });
  const saved = await deps.providers.set(record);
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'provider.status', target: input.kind, detail: input.status });
  return saved;
}

export async function checkProviderUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; kind: ProviderKind;
}) {
  const probe = deps.probes[input.kind];
  if (probe === undefined) {
    throw new InvalidProviderError('probe خودکار برای این provider وجود ندارد: ' + input.kind);
  }
  let record = await deps.providers.get(input.kind);
  if (record === null) record = defaultProviderRecord(input.kind, deps.clock.now());
  const result = await probe();
  recordProbeResult(record, { ok: result.ok, latencyMs: result.latencyMs, message: result.message, now: deps.clock.now() });
  const saved = await deps.providers.set(record);
  await recordAudit(deps, { actorOrg: input.actorOrg, action: 'provider.probe', target: input.kind, detail: result.ok ? 'up' : 'down' });
  return saved;
}

export async function replayOutboxUseCase(deps: PlatformAdminDeps, input: {
  actorOrg: string; ids: string[];
}): Promise<{ id: string; ok: boolean; status?: string; error?: string }[]> {
  const results: { id: string; ok: boolean; status?: string; error?: string }[] = [];
  for (const id of input.ids.slice(0, 100)) {
    const found = await deps.outbox.findById(id);
    if (found === null) {
      results.push({ id, ok: false, error: 'NOT_FOUND' });
      continue;
    }
    if (found.status !== 'failed') {
      results.push({ id, ok: false, error: 'NOT_FAILED:' + found.status });
      continue;
    }
    const requeued = await deps.outbox.requeue(id, deps.clock.now());
    results.push({ id, ok: true, status: requeued.status });
  }
  const okCount = results.filter((r) => r.ok).length;
  await recordAudit(deps, {
    actorOrg: input.actorOrg, action: 'outbox.replay',
    detail: okCount + '/' + results.length + ' requeued',
  });
  return results;
}

export function assertProviderKind(kind: string): ProviderKind {
  if (!isProviderKind(kind)) throw new InvalidProviderError('provider نامعتبر: ' + kind);
  return kind;
}
