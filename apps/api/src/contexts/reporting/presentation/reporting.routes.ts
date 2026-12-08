/** Reporting routes: inline run, export jobs, push projections, dashboard. */
import type { FastifyInstance } from 'fastify';
import { ReportingError } from '../domain/errors.js';
import type { Clock, ExportJobRepository, IdGenerator, ProjectionRepository, ReportDataSource } from '../application/ports.js';
import type { ReportDefinition } from '../domain/report.js';
import { dashboardUseCase, getExportJobUseCase, listReports, recordProjectionUseCase, requestExportUseCase, runReportUseCase } from '../application/reporting.js';
import { recordProjectionSchema, requestExportSchema, runReportQuerySchema } from './reporting.schemas.js';

export interface ReportingRoutesDeps {
  definitions: ReportDefinition[];
  sources: Record<string, ReportDataSource>;
  jobs: ExportJobRepository;
  projections: ProjectionRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

function orgOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-organization-id'];
  if (typeof h !== 'string' || h.length === 0) {
    throw new ReportingError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return h;
}

function queryParams(query: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof query === 'object' && query !== null) {
    for (const [k, v] of Object.entries(query)) {
      if (k === 'limit' || k === 'offset') continue;
      if (typeof v === 'string' && v.length <= 500) out[k] = v;
    }
  }
  return out;
}

export function registerReportingRoutes(app: FastifyInstance, deps: ReportingRoutesDeps): void {
  const ctx = {
    definitions: deps.definitions, sources: deps.sources, jobs: deps.jobs,
    projections: deps.projections, clock: deps.clock, idGenerator: deps.idGenerator,
  };

  app.get('/reports', async () => {
    return { data: listReports(ctx), total: listReports(ctx).length };
  });

  app.get('/reports/:code/run', async (request) => {
    const { code } = request.params as { code: string };
    const q = runReportQuerySchema.parse(request.query);
    const result = await runReportUseCase(ctx, {
      organizationId: orgOf(request), reportCode: code,
      params: queryParams(request.query),
      limit: q.limit, offset: q.offset,
    });
    return { data: result };
  });

  app.post('/reports/exports', async (request, reply) => {
    const body = requestExportSchema.parse(request.body);
    const result = await requestExportUseCase(ctx, {
      organizationId: orgOf(request), reportCode: body.reportCode,
      params: body.params, format: body.format,
      idempotencyKey: body.idempotencyKey ?? null,
    });
    reply.code(201);
    return { data: result.job, deduplicated: result.deduplicated };
  });

  app.get('/reports/exports', async (request) => {
    const items = await deps.jobs.list(orgOf(request));
    const slim = items.map((j) => ({
      id: j.id, reportCode: j.reportCode, format: j.format, status: j.status,
      rowCount: j.rowCount, createdAt: j.createdAt, finishedAt: j.finishedAt,
    }));
    return { data: slim, total: slim.length };
  });

  app.get('/reports/exports/:id', async (request) => {
    const { id } = request.params as { id: string };
    const job = await getExportJobUseCase(ctx, { organizationId: orgOf(request), jobId: id });
    return { data: job };
  });

  app.get('/reports/exports/:id/download', async (request) => {
    const { id } = request.params as { id: string };
    const job = await getExportJobUseCase(ctx, { organizationId: orgOf(request), jobId: id });
    if (job.contentBase64 === null) {
      throw new ReportingError('EXPORT_NOT_READY', 'خروجی هنوز آماده نیست.', 409);
    }
    return {
      data: {
        filename: job.reportCode + '.' + job.format,
        mimeType: job.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
        contentBase64: job.contentBase64,
      },
    };
  });

  app.post('/reports/projections', async (request, reply) => {
    const body = recordProjectionSchema.parse(request.body);
    const projection = await recordProjectionUseCase(ctx, {
      organizationId: orgOf(request), code: body.code,
      columns: body.columns, rows: body.rows as Record<string, unknown>[],
    });
    reply.code(201);
    return { data: projection };
  });

  app.get('/reports/projections/:code', async (request) => {
    const { code } = request.params as { code: string };
    const proj = await deps.projections.latest(orgOf(request), code);
    if (proj === null) {
      throw new ReportingError('PROJECTION_NOT_FOUND', 'projection یافت نشد: ' + code, 404);
    }
    return { data: proj };
  });

  app.get('/dashboards/:code', async (request) => {
    const { code } = request.params as { code: string };
    const dash = await dashboardUseCase(ctx, { organizationId: orgOf(request), dashboardCode: code });
    return { data: dash };
  });
}
