/** Reporting unit tests. */
import { describe, expect, it } from 'vitest';
import { toCsv } from './domain/report.js';
import { dashboardUseCase, recordProjectionUseCase, requestExportUseCase, runReportUseCase } from './application/reporting.js';
import { InMemoryExportJobRepository, InMemoryProjectionRepository } from './infrastructure/in-memory.repositories.js';
import type { ReportDefinition, ReportTable } from './domain/report.js';

const DEFS: ReportDefinition[] = [
  { code: 'demo.count', title: 'شمارش', description: 'demo', formats: ['csv', 'json'], requiredParams: ['ownerId'] },
];

function table(): ReportTable {
  return {
    columns: ['name', 'note', 'n'],
    rows: [
      { name: 'a,b', note: 'q"q', n: 1 },
      { name: 'plain', note: 'x', n: 2 },
    ],
  };
}

function deps() {
  let n = 0;
  return {
    definitions: DEFS,
    sources: { 'demo.count': async () => table() },
    jobs: new InMemoryExportJobRepository(),
    projections: new InMemoryProjectionRepository(),
    clock: { now: () => new Date('2026-02-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'e-' + (++n) },
  };
}

describe('reporting', () => {
  it('renders csv with quoting and bom', () => {
    const csv = toCsv(table());
    expect(csv.charCodeAt(0)).toBe(65279);
    expect(csv.includes('"a,b"')).toBe(true);
    expect(csv.includes('"q""q"')).toBe(true);
  });

  it('runs inline with pagination and validates params', async () => {
    const d = deps();
    const r = await runReportUseCase(d, { organizationId: 'o1', reportCode: 'demo.count', params: { ownerId: 'p1' }, limit: 1, offset: 1 });
    expect(r.total).toBe(2);
    expect(r.rows.length).toBe(1);
    await expect(runReportUseCase(d, { organizationId: 'o1', reportCode: 'demo.count', params: {} })).rejects.toThrow();
    await expect(runReportUseCase(d, { organizationId: 'o1', reportCode: 'nope', params: {} })).rejects.toThrow();
  });

  it('exports with idempotency and conflict detection', async () => {
    const d = deps();
    const first = await requestExportUseCase(d, {
      organizationId: 'o1', reportCode: 'demo.count',
      params: { ownerId: 'p1' }, format: 'csv', idempotencyKey: 'k-1',
    });
    expect(first.deduplicated).toBe(false);
    expect(first.job.status).toBe('done');
    const retry = await requestExportUseCase(d, {
      organizationId: 'o1', reportCode: 'demo.count',
      params: { ownerId: 'p1' }, format: 'csv', idempotencyKey: 'k-1',
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.job.id).toBe(first.job.id);
    await expect(requestExportUseCase(d, {
      organizationId: 'o1', reportCode: 'demo.count',
      params: { ownerId: 'p2' }, format: 'csv', idempotencyKey: 'k-1',
    })).rejects.toThrow();
  });

  it('rejects bad format and isolates tenants', async () => {
    const d = deps();
    await expect(requestExportUseCase(d, {
      organizationId: 'o1', reportCode: 'demo.count',
      params: { ownerId: 'p1' }, format: 'xml' as never,
    })).rejects.toThrow();
    const j = await requestExportUseCase(d, {
      organizationId: 'o1', reportCode: 'demo.count',
      params: { ownerId: 'p1' }, format: 'json',
    });
    expect(await d.jobs.findById('o2', j.job.id)).toBeNull();
  });

  it('records projections and serves dashboard widgets', async () => {
    const d = deps();
    const empty = await dashboardUseCase(d, { organizationId: 'o1', dashboardCode: 'operations' });
    expect(empty.widgets[0].rows.length).toBe(0);
    await recordProjectionUseCase(d, {
      organizationId: 'o1', code: 'ops.daily-summary',
      columns: ['k', 'v'], rows: [{ k: 'sales', v: 3 }],
    });
    const full = await dashboardUseCase(d, { organizationId: 'o1', dashboardCode: 'operations' });
    expect(full.widgets[0].rows.length).toBe(1);
    await expect(dashboardUseCase(d, { organizationId: 'o1', dashboardCode: 'nope' })).rejects.toThrow();
  });

  it('rejects oversized projections', async () => {
    const d = deps();
    const rows = [];
    for (let i = 0; i < 2001; i++) rows.push({ k: i });
    await expect(recordProjectionUseCase(d, { organizationId: 'o1', code: 'big', columns: ['k'], rows })).rejects.toThrow();
  });
});
