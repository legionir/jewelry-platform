/** Load SLO smoke — in-process inject throughput/latency on hot routes. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerOpsRoutes } from './contexts/ops/presentation/ops.routes.js';
import { createOpsDeps } from './contexts/ops/container.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify({ logger: false });
  registerErrorHandler(app);
  registerOpsRoutes(app, createOpsDeps([]));
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

describe('slo smoke', () => {
  it('200 sequential hot-route injects stay within budget', async () => {
    const org = { 'x-organization-id': 'org-slo' };
    for (let i = 0; i < 20; i++) {
      await app.inject({ method: 'GET', url: '/ops/health' });
    }
    const samples: number[] = [];
    let errors = 0;
    for (let i = 0; i < 200; i++) {
      const started = Date.now();
      const res = i % 2 === 0
        ? await app.inject({ method: 'GET', url: '/ops/health' })
        : await app.inject({
          method: 'POST', url: '/ops/logs', headers: org,
          payload: { level: 'info', message: 'slo-' + i, request_id: 'slo-' + i, context: {} },
        });
      samples.push(Date.now() - started);
      if (res.statusCode !== 200 && res.statusCode !== 201) errors += 1;
    }
    samples.sort((a, b) => a - b);
    const p50 = percentile(samples, 50);
    const p95 = percentile(samples, 95);
    const p99 = percentile(samples, 99);
    console.log('slo smoke ms p50=' + p50 + ' p95=' + p95 + ' p99=' + p99 + ' errors=' + errors);
    expect(errors).toBe(0);
    expect(p95).toBeLessThan(50);
    expect(p99).toBeLessThan(100);
  }, 60000);

  it('50-way concurrent health burst all succeed', async () => {
    const burst = Array.from({ length: 50 }, () => app.inject({ method: 'GET', url: '/ops/health' }));
    const results = await Promise.all(burst);
    expect(results.every((r) => r.statusCode === 200)).toBe(true);
  });
});
