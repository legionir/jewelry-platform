/**
 * Ops context — تست‌های HTTP routeها با Fastify inject و repositoryهای in-memory.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerOpsRoutes } from './presentation/ops.routes.js';
import { createOpsDeps } from './container.js';
import { createSnapshotSource } from './application/snapshot-sources.js';
import { createSnapshot } from './domain/backup.js';

const ORGANIZATION = 'org-ops-test';

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify({ logger: false });
  registerErrorHandler(app);
  const { registerObservability } = await import('./observability.js');
  const { InMemoryMetricsRegistry } = await import('./domain/metrics.js');
  registerObservability(app, {
    metricsRegistry: new InMemoryMetricsRegistry(),
    securityHeaders: true,
  });

  // منبع snapshot ساده روی آرایه حافظه
  let data: unknown[] = [{ id: 'sku-1', name: 'انگشتر' }];
  const source = {
    name: 'test.sku',
    serialize: () => data,
    restore: (input: unknown[]) => {
      data = [...input];
    },
    size: () => data.length,
  };

  const deps = createOpsDeps([source]);
  registerOpsRoutes(app, deps);
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('ops health/metrics', () => {
  it('GET /ops/health وضعیت سالم برمی‌گرداند', async () => {
    const response = await app.inject({ method: 'GET', url: '/ops/health' });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { status: string; uptime_seconds: number };
    expect(body.status).toBe('ok');
    expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);
  });

  it('GET /ops/metrics لیست sampleها را برمی‌گرداند', async () => {
    const response = await app.inject({ method: 'GET', url: '/ops/metrics' });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { sample_count: number; samples: unknown[] };
    expect(Array.isArray(body.samples)).toBe(true);
    expect(body.sample_count).toBe(body.samples.length);
  });
});

describe('ops logs', () => {
  it('POST/GET /ops/logs چرخه کامل ثبت و خواندن', async () => {
    const write = await app.inject({
      method: 'POST',
      url: '/ops/logs',
      headers: { 'x-organization-id': ORGANIZATION },
      payload: {
        level: 'info',
        message: 'تست ثبت لاگ',
        request_id: 'req-1',
        context: { foo: 'bar' },
      },
    });
    expect(write.statusCode).toBe(201);

    const read = await app.inject({
      method: 'GET',
      url: '/ops/logs?limit=10',
      headers: { 'x-organization-id': ORGANIZATION },
    });
    expect(read.statusCode).toBe(200);
    const body = read.json() as { items: { message: string; level: string }[]; count: number };
    expect(body.count).toBeGreaterThanOrEqual(1);
    expect(body.items.some((entry) => entry.message === 'تست ثبت لاگ')).toBe(true);
  });

  it('سطح لاگ نامعتبر خطای 400 VALIDATION/INVALID می‌دهد', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/ops/logs',
      payload: { level: 'trace', message: 'x' },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('ops snapshots/restore', () => {
  it('چرخه کامل snapshot → تغییر داده → restore', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/ops/snapshots',
      headers: { 'x-organization-id': ORGANIZATION },
      payload: { description: 'قبل از تغییر' },
    });
    expect(create.statusCode).toBe(201);
    const created = create.json() as { id: string; sources: Record<string, number> };
    expect(created.sources['test.sku']).toBe(1);

    const list = await app.inject({ method: 'GET', url: '/ops/snapshots' });
    expect(list.statusCode).toBe(200);
    const listed = list.json() as { items: { id: string }[] };
    expect(listed.items.some((s) => s.id === created.id)).toBe(true);

    const get = await app.inject({ method: 'GET', url: `/ops/snapshots/${created.id}` });
    expect(get.statusCode).toBe(200);

    const restore = await app.inject({
      method: 'POST',
      url: `/ops/snapshots/${created.id}/restore`,
    });
    expect(restore.statusCode).toBe(200);
    const restored = restore.json() as { restored: string[]; entity_count: number };
    expect(restored.restored).toContain('test.sku');
    expect(restored.entity_count).toBe(1);
  });

  it('restore برای snapshot ناموجود خطای 404 می‌دهد', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/ops/snapshots/missing/restore',
    });
    expect(response.statusCode).toBe(404);
    const body = response.json() as { error: { code: string } };
    expect(body.error.code).toBe('SNAPSHOT_NOT_FOUND');
  });
});

describe('ops snapshot (unit)', () => {
  it('createSnapshot داده منابع را در data قرار می‌دهد', () => {
    const snapshot = createSnapshot({
      id: 'snap-x',
      organizationId: null,
      description: 'تست',
      data: { 'a.b': [1, 2] },
      now: new Date('2026-01-01T00:00:00Z'),
    });
    expect(snapshot.id).toBe('snap-x');
    expect(snapshot.data['a.b']).toEqual([1, 2]);
  });

  it('createSnapshotSource منبع نامعتبر را رد می‌کند', () => {
    expect(() => createSnapshotSource('bad', {})).toThrow(/پیاده نکرده/);
  });
});

describe('rate limit per-IP', () => {
  it('درخواست‌های بیش از حد مجاز خطای 429 می‌دهند', async () => {
    const { registerObservability } = await import('./observability.js');
    const { InMemoryMetricsRegistry } = await import('./domain/metrics.js');
    const limited = Fastify({ logger: false });
    registerErrorHandler(limited);
    registerObservability(limited, {
      metricsRegistry: new InMemoryMetricsRegistry(),
      securityHeaders: true,
      rateLimit: { max: 3, windowMs: 60_000 },
      rateLimitPrefixes: ['/ops/health'],
    });
    limited.get('/ops/health', async () => ({ status: 'ok' }));
    await limited.ready();

    for (let i = 0; i < 3; i += 1) {
      const ok = await limited.inject({ method: 'GET', url: '/ops/health' });
      expect(ok.statusCode).toBe(200);
    }
    const blocked = await limited.inject({ method: 'GET', url: '/ops/health' });
    expect(blocked.statusCode).toBe(429);
    const body = blocked.json() as { error: { code: string } };
    expect(body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBe('60');
    await limited.close();
  });

  it('هدرهای امنیتی روی پاسخ‌ها ست می‌شوند', async () => {
    const response = await app.inject({ method: 'GET', url: '/ops/health' });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
  });
});
