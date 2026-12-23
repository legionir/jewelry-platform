/** Platform-admin routes tests. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerPlatformAdminRoutes } from './presentation/platform-admin.routes.js';
import { InMemoryAdminAuditRepository, InMemoryProviderRepository, InMemorySupportRepository, InMemoryTenantRepository } from './infrastructure/in-memory.repositories.js';

const PLATFORM_KEY = 'test-platform-key';

function buildApp() {
  const app = Fastify();
  let n = 0;
  const store = new Map<string, { id: string; status: string; attempts: number }>();
  store.set('m1', { id: 'm1', status: 'failed', attempts: 1 });
  registerPlatformAdminRoutes(app, {
    tenants: new InMemoryTenantRepository(),
    support: new InMemorySupportRepository(),
    providers: new InMemoryProviderRepository(),
    audit: new InMemoryAdminAuditRepository(),
    outbox: {
      findById: async (id: string) => store.get(id) ?? null,
      requeue: async (id: string) => {
        const m = store.get(id);
        if (m === undefined) throw new Error('missing');
        const next = { id: m.id, status: 'pending', attempts: m.attempts + 1 };
        store.set(id, next);
        return next;
      },
    },
    probes: { rate: async () => ({ ok: true, latencyMs: 5, message: 'rate ok' }) },
    clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
    idGenerator: { generate: () => 'r-' + (++n) },
    platformKey: PLATFORM_KEY,
  });
  return app;
}

function admin(h: Record<string, string>): Record<string, string> {
  return { ...h, 'x-platform-key': PLATFORM_KEY };
}

describe('platform-admin routes', () => {
  it('gates admin endpoints with platform key', async () => {
    const app = buildApp();
    const denied = await app.inject({ method: 'GET', url: '/admin/tenants', headers: { 'x-organization-id': 'platform' } });
    expect(denied.statusCode).toBe(403);
    const ok = await app.inject({ method: 'GET', url: '/admin/tenants', headers: admin({ 'x-organization-id': 'platform' }) });
    expect(ok.statusCode).toBe(200);
  });

  it('fails closed when the platform key is not configured', async () => {
    const app = buildApp();
    // شبیه‌سازی نبود کلید در پروداکشن با ساخت مستقیم مسیرها
    const bare = (await import('fastify')).default();
    bare.setErrorHandler((err, _req, reply) => {
      const e = err as { statusCode?: number; code?: string; message?: string };
      return reply.status(e.statusCode ?? 500).send({ error: { code: e.code ?? 'ERROR', message: e.message } });
    });
    registerPlatformAdminRoutes(bare, {
      tenants: new InMemoryTenantRepository(), support: new InMemorySupportRepository(),
      providers: new InMemoryProviderRepository(), audit: new InMemoryAdminAuditRepository(),
      outbox: { findById: async () => null, requeue: async () => { throw new Error('unexpected'); } },
      probes: {}, clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
      idGenerator: { generate: () => 'x' }, platformKey: '',
    });
    const res = await bare.inject({ method: 'GET', url: '/admin/tenants', headers: { 'x-organization-id': 'platform', 'x-platform-key': '' } });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('PLATFORM_NOT_CONFIGURED');
    void app;
  });

  it('syncs, lists, suspends and reactivates a tenant', async () => {
    const app = buildApp();
    const h = admin({ 'x-organization-id': 'platform' });
    const sync = await app.inject({ method: 'POST', url: '/admin/tenants/sync', headers: h, payload: { organizationId: 'o1', name: 'Org 1' } });
    expect(sync.statusCode).toBe(200);
    const list = await app.inject({ method: 'GET', url: '/admin/tenants?status=active', headers: h });
    expect(list.json().total).toBe(1);
    const sus = await app.inject({ method: 'POST', url: '/admin/tenants/o1/suspend', headers: h, payload: { reason: 'تخلف محرز و مستند' } });
    expect(sus.json().data.status).toBe('suspended');
    const self = await app.inject({ method: 'GET', url: '/admin/tenants/o1', headers: { 'x-organization-id': 'o1' } });
    expect(self.statusCode).toBe(403);
    const byAdmin = await app.inject({ method: 'GET', url: '/admin/tenants/o1', headers: h });
    expect(byAdmin.statusCode).toBe(200);
    const rea = await app.inject({ method: 'POST', url: '/admin/tenants/o1/reactivate', headers: h });
    expect(rea.json().data.status).toBe('active');
  });

  it('keeps support tickets org-scoped', async () => {
    const app = buildApp();
    const t = await app.inject({
      method: 'POST', url: '/admin/support/tickets',
      headers: { 'x-organization-id': 'o1' },
      payload: { subject: 'مشکل ورود به سامانه', message: 'از دیروز نمی‌توانم وارد شوم لطفا بررسی کنید' },
    });
    expect(t.statusCode).toBe(201);
    const id = t.json().data.id;
    const mine = await app.inject({ method: 'GET', url: '/admin/support/tickets', headers: { 'x-organization-id': 'o1' } });
    expect(mine.json().total).toBe(1);
    const yours = await app.inject({ method: 'GET', url: '/admin/support/tickets', headers: { 'x-organization-id': 'o2' } });
    expect(yours.json().total).toBe(0);
    const note = await app.inject({
      method: 'POST', url: '/admin/support/tickets/' + id + '/resolve',
      headers: admin({ 'x-organization-id': 'platform' }),
      payload: { resolution: 'بررسی و رفع شد' },
    });
    expect(note.json().data.status).toBe('resolved');
  });

  it('checks providers and replays outbox', async () => {
    const app = buildApp();
    const h = admin({ 'x-organization-id': 'platform' });
    const set = await app.inject({ method: 'POST', url: '/admin/providers/sms/status', headers: h, payload: { status: 'degraded', message: 'تلگرام' } });
    expect(set.json().data.mode).toBe('manual');
    const check = await app.inject({ method: 'POST', url: '/admin/providers/rate/check', headers: h });
    expect(check.json().data.status).toBe('up');
    const noProbe = await app.inject({ method: 'POST', url: '/admin/providers/sms/check', headers: h });
    expect(noProbe.statusCode).toBe(422);
    const replay = await app.inject({ method: 'POST', url: '/admin/outbox/replay', headers: h, payload: { ids: ['m1', 'ghost'] } });
    expect(replay.json().data[0].ok).toBe(true);
    expect(replay.json().data[1].error).toBe('NOT_FOUND');
    const audit = await app.inject({ method: 'GET', url: '/admin/audit?action=outbox.replay', headers: h });
    expect(audit.json().total).toBe(1);
  });
});
