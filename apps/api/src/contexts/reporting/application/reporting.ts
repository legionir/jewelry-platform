/** Reporting use cases: inline run, export jobs, push projections, dashboard. */
import { ExportJobNotFoundError, InvalidReportParamsError, ProjectionTooLargeError, ReportNotFoundError } from '../domain/errors.js';
import { assertNoExportConflict, checkTableSize, createExportJob, sameExportRequest } from '../domain/report.js';
import type { ExportFormat, ExportJob, Projection, ReportDefinition } from '../domain/report.js';
import { MAX_PROJECTION_ROWS } from '../domain/report.js';
import type { Clock, ExportJobRepository, IdGenerator, ProjectionRepository, ReportDataSource } from './ports.js';

export interface ReportingDeps {
  definitions: ReportDefinition[];
  sources: Record<string, ReportDataSource>;
  jobs: ExportJobRepository;
  projections: ProjectionRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

export interface DashboardWidget { readonly title: string; readonly projectionCode: string; }
export interface DashboardDefinition { readonly code: string; readonly title: string; readonly widgets: DashboardWidget[]; }

export const DASHBOARDS: DashboardDefinition[] = [
  {
    code: 'operations', title: 'داشبورد عملیات',
    widgets: [
      { title: 'خلاصه روزانه', projectionCode: 'ops.daily-summary' },
      { title: 'وضعیت صف‌ها', projectionCode: 'ops.queue-status' },
    ],
  },
];

export function listReports(deps: ReportingDeps): ReportDefinition[] {
  return deps.definitions;
}

function findDefinition(deps: ReportingDeps, code: string): ReportDefinition {
  const def = deps.definitions.find((d) => d.code === code);
  if (def === undefined) throw new ReportNotFoundError(code);
  return def;
}

function assertParams(def: ReportDefinition, params: Record<string, string>): void {
  for (const key of def.requiredParams) {
    if (params[key] === undefined || params[key].trim().length === 0) {
      throw new InvalidReportParamsError('پارامتر الزامی: ' + key);
    }
  }
}

export async function runReportUseCase(deps: ReportingDeps, input: {
  organizationId: string; reportCode: string; params: Record<string, string>;
  limit?: number | undefined; offset?: number | undefined;
}): Promise<{ definition: ReportDefinition; columns: string[]; rows: Record<string, unknown>[]; total: number }> {
  const def = findDefinition(deps, input.reportCode);
  assertParams(def, input.params);
  const source = deps.sources[input.reportCode];
  if (source === undefined) throw new ReportNotFoundError(input.reportCode);
  const table = await source(input.organizationId, input.params);
  checkTableSize(table);
  const limit = input.limit ?? 100;
  const offset = input.offset ?? 0;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new InvalidReportParamsError('limit باید بین ۱ تا ۱۰۰۰ باشد.');
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new InvalidReportParamsError('offset نامعتبر است.');
  }
  return { definition: def, columns: table.columns, rows: table.rows.slice(offset, offset + limit), total: table.rows.length };
}

export async function requestExportUseCase(deps: ReportingDeps, input: {
  organizationId: string; reportCode: string; params: Record<string, string>;
  format: ExportFormat; idempotencyKey?: string | null;
}): Promise<{ job: ExportJob; deduplicated: boolean }> {
  const def = findDefinition(deps, input.reportCode);
  if (!def.formats.includes(input.format)) {
    throw new InvalidReportParamsError('فرمت مجاز نیست: ' + input.format);
  }
  assertParams(def, input.params);
  if (input.idempotencyKey !== null && input.idempotencyKey !== undefined) {
    const prior = await deps.jobs.findByIdempotencyKey(input.organizationId, input.idempotencyKey);
    if (prior !== null) {
      assertNoExportConflict(prior, input.idempotencyKey, input.reportCode, input.params, input.format);
      return { job: prior, deduplicated: true };
    }
  }
  const source = deps.sources[input.reportCode];
  if (source === undefined) throw new ReportNotFoundError(input.reportCode);
  const table = await source(input.organizationId, input.params);
  const job = createExportJob({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    reportCode: input.reportCode, params: input.params, format: input.format,
    table, idempotencyKey: input.idempotencyKey ?? null, now: deps.clock.now(),
  });
  if (input.idempotencyKey !== null && input.idempotencyKey !== undefined) {
    const race = await deps.jobs.findByIdempotencyKey(input.organizationId, input.idempotencyKey);
    if (race !== null) {
      if (sameExportRequest(race, input.reportCode, input.params, input.format)) {
        return { job: race, deduplicated: true };
      }
    }
  }
  return { job: await deps.jobs.create(job), deduplicated: false };
}

export async function getExportJobUseCase(deps: ReportingDeps, input: {
  organizationId: string; jobId: string;
}): Promise<ExportJob> {
  const job = await deps.jobs.findById(input.organizationId, input.jobId);
  if (job === null) throw new ExportJobNotFoundError(input.jobId);
  return job;
}

export async function recordProjectionUseCase(deps: ReportingDeps, input: {
  organizationId: string; code: string; columns: string[]; rows: Record<string, unknown>[];
}): Promise<Projection> {
  if (input.code.trim().length === 0) {
    throw new InvalidReportParamsError('کد projection الزامی است.');
  }
  if (input.rows.length > MAX_PROJECTION_ROWS) {
    throw new ProjectionTooLargeError();
  }
  const projection: Projection = {
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    code: input.code, columns: input.columns, rows: input.rows,
    recordedAt: deps.clock.now(),
  };
  return deps.projections.record(projection);
}

export async function dashboardUseCase(deps: ReportingDeps, input: {
  organizationId: string; dashboardCode: string;
}): Promise<{ code: string; title: string; widgets: { title: string; projectionCode: string; rows: Record<string, unknown>[]; columns: string[] }[] }> {
  const def = DASHBOARDS.find((d) => d.code === input.dashboardCode);
  if (def === undefined) throw new ReportNotFoundError(input.dashboardCode);
  const widgets = [];
  for (const w of def.widgets) {
    const proj = await deps.projections.latest(input.organizationId, w.projectionCode);
    widgets.push({ title: w.title, projectionCode: w.projectionCode, rows: proj === null ? [] : proj.rows, columns: proj === null ? [] : proj.columns });
  }
  return { code: def.code, title: def.title, widgets };
}
