/** Reporting routes tests. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerReportingRoutes } from './presentation/reporting.routes.js';
import { InMemoryExportJobRepository, InMemoryProjectionRepository } from './infrastructure/in-memory.repositories.js';
import type { ReportDefinition } from './domain/report.js';

const DEFS: ReportDefinition[] = [
  { code: 'demo.items', title: 'اقلام', description: 'demo', formats: ['csv', 'json'], requiredParams: [] },
];

function buildApp() {
  const app = Fastify();
  let n = 0;
  registerReportingRoutes(app, {
    definitions: DEFS,
    sources: {
      'demo.items': async () => ({
        columns: ['id', 'title'],
        rows: [{ id: '1', title: 'x' }, { id: '2', title: 'y' }],
      }),
    },
    jobs: new InMemoryExportJobRepository(),
    projections: new InMemoryProjectionRepository(),
    clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
    idGenerator: { generate: () => 'r-' + (++n) },
  });
  return app;
}

describe('reporting routes', () => {
  it('requires tenant header', async () => {
    const app = buildApp();
    const r = await app.inject({ method: 'GET', url: '/reports' });
    expect(r.statusCode).toBe(200);
    const need = await app.inject({ method: 'GET', url: '/reports/demo.items/run' });
    expect(need.statusCode).toBe(400);
  });

  it('runs inline, exports csv and downloads it', async () => {
    const app = buildApp();
    const h = { 'x-organization-id': 'o1' };
    const run = await app.inject({ method: 'GET', url: '/reports/demo.items/run?limit=1', headers: h });
    expect(run.statusCode).toBe(200);
    expect(run.json().data.total).toBe(2);
    expect(run.json().data.rows.length).toBe(1);
    const ex = await app.inject({
      method: 'POST', url: '/reports/exports', headers: h,
      payload: { reportCode: 'demo.items', params: {}, format: 'csv', idempotencyKey: 'e-1' },
    });
    expect(ex.statusCode).toBe(201);
    const jobId = ex.json().data.id;
    const again = await app.inject({
      method: 'POST', url: '/reports/exports', headers: h,
      payload: { reportCode: 'demo.items', params: {}, format: 'csv', idempotencyKey: 'e-1' },
    });
    expect(again.json().deduplicated).toBe(true);
    const dl = await app.inject({ method: 'GET', url: '/reports/exports/' + jobId + '/download', headers: h });
    expect(dl.statusCode).toBe(200);
    const text = Buffer.from(dl.json().data.contentBase64, 'base64').toString('utf8');
    expect(text.includes('id,title')).toBe(true);
    const other = await app.inject({ method: 'GET', url: '/reports/exports/' + jobId, headers: { 'x-organization-id': 'o2' } });
    expect(other.statusCode).toBe(404);
  });

  it('pushes projection and reads dashboard', async () => {
    const app = buildApp();
    const h = { 'x-organization-id': 'o1' };
    const p = await app.inject({
      method: 'POST', url: '/reports/projections', headers: h,
      payload: { code: 'ops.daily-summary', columns: ['k'], rows: [{ k: 'v' }] },
    });
    expect(p.statusCode).toBe(201);
    const dash = await app.inject({ method: 'GET', url: '/dashboards/operations', headers: h });
    expect(dash.statusCode).toBe(200);
    expect(dash.json().data.widgets[0].rows.length).toBe(1);
  });
});
