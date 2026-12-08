/** Platform-admin unit tests. */
import { describe, expect, it } from 'vitest';
import { checkProviderUseCase, getProvidersUseCase, listTenantsUseCase, noteTicketUseCase, openTicketUseCase, reactivateTenantUseCase, replayOutboxUseCase, resolveTicketUseCase, setProviderStatusUseCase, suspendTenantUseCase, syncTenantUseCase } from './application/platform-admin.js';
import { InMemoryAdminAuditRepository, InMemoryProviderRepository, InMemorySupportRepository, InMemoryTenantRepository } from './infrastructure/in-memory.repositories.js';

function deps(outbox?: { findById: (id: string) => Promise<{ id: string; status: string; attempts: number } | null>; requeue: (id: string, now: Date) => Promise<{ id: string; status: string; attempts: number }>; }) {
  let n = 0;
  const store = new Map<string, { id: string; status: string; attempts: number }>();
  return {
    tenants: new InMemoryTenantRepository(),
    support: new InMemorySupportRepository(),
    providers: new InMemoryProviderRepository(),
    audit: new InMemoryAdminAuditRepository(),
    outbox: outbox ?? {
      findById: async (id: string) => store.get(id) ?? null,
      requeue: async (id: string) => {
        const m = store.get(id);
        if (m === undefined) throw new Error('missing');
        const next = { id: m.id, status: 'pending', attempts: m.attempts + 1 };
        store.set(id, next);
        return next;
      },
    },
    probes: {
      tax: async () => ({ ok: true, latencyMs: 12, message: 'tax ok' }),
    },
    clock: { now: () => new Date('2026-02-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'a-' + (++n) },
    seedOutbox: store,
  };
}

describe('platform-admin', () => {
  it('syncs, suspends and reactivates tenants', async () => {
    const d = deps();
    await syncTenantUseCase(d, { actorOrg: 'platform', organizationId: 'o1', name: 'Org 1' });
    const suspended = await suspendTenantUseCase(d, { actorOrg: 'platform', organizationId: 'o1', reason: 'تخلف مالی محرز' });
    expect(suspended.status).toBe('suspended');
    await expect(suspendTenantUseCase(d, { actorOrg: 'platform', organizationId: 'o1', reason: 'دوباره' })).rejects.toThrow();
    const active = await reactivateTenantUseCase(d, { actorOrg: 'platform', organizationId: 'o1' });
    expect(active.status).toBe('active');
    await expect(reactivateTenantUseCase(d, { actorOrg: 'platform', organizationId: 'o1' })).rejects.toThrow();
    const list = await listTenantsUseCase(d, 'active');
    expect(list.length).toBe(1);
    const audit = await d.audit.list({ action: 'tenant.suspend' });
    expect(audit.length).toBe(1);
  });

  it('runs support lifecycle with audit trail', async () => {
    const d = deps();
    const t = await openTicketUseCase(d, { organizationId: 'o1', subject: 'مشکل ورود به سامانه', message: 'از دیروز نمی‌توانم وارد شوم لطفا بررسی کنید' });
    expect(t.status).toBe('open');
    const noted = await noteTicketUseCase(d, { actorOrg: 'platform', organizationId: 'o1', ticketId: t.id, message: 'در حال بررسی' });
    expect(noted.status).toBe('in-progress');
    expect(noted.trail.length).toBe(2);
    const resolved = await resolveTicketUseCase(d, { actorOrg: 'platform', organizationId: 'o1', ticketId: t.id, resolution: 'مشکل برطرف شد' });
    expect(resolved.status).toBe('resolved');
    await expect(noteTicketUseCase(d, { actorOrg: 'o1', organizationId: 'o1', ticketId: t.id, message: 'x' })).rejects.toThrow();
  });

  it('tracks provider status manual and probe', async () => {
    const d = deps();
    const manual = await setProviderStatusUseCase(d, { actorOrg: 'platform', kind: 'sms', status: 'degraded', message: 'تاخیر مخابرات' });
    expect(manual.mode).toBe('manual');
    const probed = await checkProviderUseCase(d, { actorOrg: 'platform', kind: 'tax' });
    expect(probed.status).toBe('up');
    expect(probed.mode).toBe('auto');
    expect(probed.history.length).toBe(1);
    await expect(checkProviderUseCase(d, { actorOrg: 'platform', kind: 'sms' })).rejects.toThrow();
    const all = await getProvidersUseCase(d);
    expect(all.length).toBe(2);
  });

  it('replays failed outbox messages by id', async () => {
    const d = deps();
    d.seedOutbox.set('m1', { id: 'm1', status: 'failed', attempts: 2 });
    d.seedOutbox.set('m2', { id: 'm2', status: 'sent', attempts: 1 });
    const results = await replayOutboxUseCase(d, { actorOrg: 'platform', ids: ['m1', 'm2', 'ghost'] });
    expect(results[0].ok).toBe(true);
    expect(results[0].status).toBe('pending');
    expect(results[1].ok).toBe(false);
    expect(results[2].error).toBe('NOT_FOUND');
    const audit = await d.audit.list({ action: 'outbox.replay' });
    expect(audit.length).toBe(1);
  });
});
