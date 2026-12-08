/** Reporting ports. */
import type { ExportJob, Projection, ReportTable } from '../domain/report.js';

export interface IdGenerator { generate(): string; }
export interface Clock { now(): Date; }
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };

/** منبع داده pull-based یک گزارش (در routes/index.ts با closure روی repoها پر می‌شود). */
export type ReportDataSource = (
  organizationId: string,
  params: Record<string, string>,
) => Promise<ReportTable>;

export interface ExportJobRepository {
  create(job: ExportJob): Promise<ExportJob>;
  findById(org: string, id: string): Promise<ExportJob | null>;
  findByIdempotencyKey(org: string, key: string): Promise<ExportJob | null>;
  list(org: string): Promise<ExportJob[]>;
}

export interface ProjectionRepository {
  record(p: Projection): Promise<Projection>;
  latest(org: string, code: string): Promise<Projection | null>;
  listCodes(org: string): Promise<string[]>;
}
