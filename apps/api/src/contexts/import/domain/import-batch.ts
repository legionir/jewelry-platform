/**
 * Import context — entityهای دامنه ایمپورت.
 *
 * batch ایمپورت یک اجرای intake است که با batchId یکتا شناسه می‌شود. برای
 * idempotency، نتیجه commit (و dry-run) با همان batchId ذخیره می‌شود تا اجرای
 * دوباره همان batchId بدون تغییر پایدار دوم، همان نتیجه اول را برگرداند.
 */

/** وضعیت batch ایمپورت. */
export const ImportBatchStatus = {
  DRY_RUN: 'dry_run',
  COMMITTED: 'committed',
} as const;
export type ImportBatchStatus = (typeof ImportBatchStatus)[keyof typeof ImportBatchStatus];

/** یک رکورد خطای سطری در گزارش. */
export interface ImportRowError {
  /** شماره رکورد (1-based، بدون احتساب هدر). */
  row: number;
  code: string;
  message: string;
}

/** رکورد خام ورودی پس از تجزیه فایل (قبل از mapping). */
export interface RawRecord {
  row: number;
  data: Record<string, unknown>;
}

/** نتیجه mapping یک رکورد به تعریف catalog. */
export interface MappedSkuRecord {
  row: number;
  organizationId: string;
  designId: string;
  categoryId: string;
  skuCode: string;
  barcode: string | null;
  description: string;
}

/** گزارش dry-run. */
export interface DryRunReport {
  batchId: string;
  organizationId: string;
  format: string;
  totalRows: number;
  valid: number;
  invalid: number;
  skipped: number;
  rowErrors: ImportRowError[];
  /** رکوردهای معتبر نگاشت‌شده (برای شفافیت گزارش). */
  mapped: MappedSkuRecord[];
}

/** گزارش reconciliation پس از commit. */
export interface ReconciliationReport {
  batchId: string;
  organizationId: string;
  totalRows: number;
  created: number;
  duplicates: number;
  missingRequiredField: number;
  mappingMisses: number;
  skipped: number;
  rowErrors: ImportRowError[];
}

/** پیشرفت commit چندمرحله‌ای (قابل ازسرگیری): شمارنده‌ها و خطاهای انباشته. */
export interface CommitProgress {
  /** تعداد رکوردهای mapped پردازش‌شده (کرسر ازسرگیری). */
  processed: number;
  created: number;
  duplicates: number;
  mappingMisses: number;
  rowErrors: ImportRowError[];
}

/** entity batch ایمپورت (ذخیره‌شده برای idempotency). */
export interface ImportBatch {
  readonly batchId: string;
  readonly organizationId: string;
  readonly status: ImportBatchStatus;
  readonly format: string;
  readonly createdAt: Date;
  readonly dryRunReport: DryRunReport | null;
  readonly commitProgress?: CommitProgress | undefined;
  readonly reconciliationReport: ReconciliationReport | null;
}
