/**
 * Reporting — report definitions, projections, export jobs, CSV renderer.
 * Files pin rendered bytes at creation time; later data changes never
 * rewrite an existing export (append-only semantics).
 */
import { ExportConflictError, InvalidReportParamsError, ProjectionTooLargeError } from './errors.js';

const NL = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const BOM = String.fromCharCode(65279);

export const EXPORT_FORMATS = ['csv', 'json'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export function isExportFormat(value: string): value is ExportFormat {
  return (EXPORT_FORMATS as readonly string[]).includes(value);
}

/** ستون‌بندی و سطرهای یک گزارش اجرا‌شده. */
export interface ReportTable {
  readonly columns: string[];
  readonly rows: Record<string, unknown>[];
}

/** تعریف ایستای یک گزارش. */
export interface ReportDefinition {
  readonly code: string;
  readonly title: string;
  readonly description: string;
  readonly formats: ExportFormat[];
  readonly requiredParams: string[];
}

/** projection ذخیره‌شده (push-based) برای داشبوردها. */
export interface Projection {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly columns: string[];
  readonly rows: Record<string, unknown>[];
  readonly recordedAt: Date;
}

export type ExportJobStatus = 'queued' | 'running' | 'done' | 'failed';

/** job خروجی گرفتن (CSV/JSON) — بایت نهایی هنگام ساخت پین می‌شود. */
export interface ExportJob {
  readonly id: string;
  readonly organizationId: string;
  readonly reportCode: string;
  readonly params: Record<string, string>;
  readonly format: ExportFormat;
  status: ExportJobStatus;
  readonly columns: string[];
  readonly rowCount: number;
  contentBase64: string | null;
  error: string | null;
  readonly idempotencyKey: string | null;
  readonly createdAt: Date;
  finishedAt: Date | null;
}

export const MAX_EXPORT_ROWS = 5000;
export const MAX_PROJECTION_ROWS = 2000;
export const MAX_PROJECTION_KEYS = 50;

export function checkTableSize(table: ReportTable): void {
  if (table.columns.length === 0 || table.columns.length > MAX_PROJECTION_KEYS) {
    throw new InvalidReportParamsError('تعداد ستون‌ها نامعتبر است.');
  }
  if (table.rows.length > MAX_EXPORT_ROWS) {
    throw new InvalidReportParamsError('تعداد سطرها بیش از حد مجاز است.');
  }
  for (const row of table.rows) {
    if (Object.keys(row).length > MAX_PROJECTION_KEYS) {
      throw new ProjectionTooLargeError();
    }
  }
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = value instanceof Date ? value.toISOString() : String(value);
  if (s.includes('"') || s.includes(',') || s.includes(NL) || s.includes(CR)) {
    return '"' + s.split('"').join('""') + '"';
  }
  return s;
}

/** رندر CSV با BOM برای سازگاری با Excel فارسی. */
export function toCsv(table: ReportTable): string {
  const lines = [table.columns.map(escapeCsvCell).join(',')];
  for (const row of table.rows) {
    lines.push(table.columns.map((c) => escapeCsvCell(row[c])).join(','));
  }
  return BOM + lines.join(NL);
}

/** ساخت job خروجی از جدول اجرا‌شده. */
export function createExportJob(input: {
  id: string; organizationId: string; reportCode: string;
  params: Record<string, string>; format: ExportFormat;
  table: ReportTable; idempotencyKey: string | null; now: Date;
}): ExportJob {
  checkTableSize(input.table);
  const body = input.format === 'csv' ? toCsv(input.table) : JSON.stringify({ columns: input.table.columns, rows: input.table.rows });
  return {
    id: input.id, organizationId: input.organizationId, reportCode: input.reportCode,
    params: input.params, format: input.format, status: 'done',
    columns: input.table.columns, rowCount: input.table.rows.length,
    contentBase64: Buffer.from(body, 'utf8').toString('base64'),
    error: null, idempotencyKey: input.idempotencyKey, createdAt: input.now, finishedAt: input.now,
  };
}

export function sameExportRequest(a: ExportJob, reportCode: string, params: Record<string, string>, format: ExportFormat): boolean {
  return a.reportCode === reportCode && a.format === format && JSON.stringify(a.params) === JSON.stringify(params);
}

export function assertNoExportConflict(existing: ExportJob | null, key: string, reportCode: string, params: Record<string, string>, format: ExportFormat): void {
  if (existing !== null && !sameExportRequest(existing, reportCode, params, format)) {
    throw new ExportConflictError(key);
  }
}
