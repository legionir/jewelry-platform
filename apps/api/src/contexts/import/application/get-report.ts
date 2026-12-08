/**
 * Import context — use case «دریافت گزارش‌های batch».
 *
 * گزارش dry-run یا reconciliation ذخیره‌شده برای batchId را برمی‌گرداند؛
 * برای batch ناشناخته خطای ImportBatchNotFoundError می‌دهد.
 * پیشرفت commit چندمرحله‌ای هم گزارش می‌شود تا کلاینت بتواند ازسر بگیرد.
 */

import type { DryRunReport, ReconciliationReport } from '../domain/import-batch.js';
import { ImportBatchNotFoundError } from '../domain/errors.js';
import type { ImportBatchRepository } from './ports.js';

/** وابستگی‌های use case گزارش. */
export interface GetReportDeps {
  batchRepository: ImportBatchRepository;
}

/** ورودی use case گزارش. */
export interface GetReportInput {
  organizationId: string;
  batchId: string;
}

/** پیشرفت commit قابل ازسرگیری. */
export interface CommitProgressView {
  processed: number;
  total: number;
  complete: boolean;
}

/** خروجی use case گزارش. */
export interface GetReportOutput {
  batchId: string;
  status: string;
  dryRun: DryRunReport | null;
  reconciliation: ReconciliationReport | null;
  progress: CommitProgressView | null;
}

/** اجرای use case گزارش. */
export async function getImportReportUseCase(
  deps: GetReportDeps,
  input: GetReportInput,
): Promise<GetReportOutput> {
  const batch = await deps.batchRepository.findByBatchId(input.organizationId, input.batchId);
  if (batch === null) {
    throw new ImportBatchNotFoundError(input.batchId);
  }
  let progress: CommitProgressView | null = null;
  if (batch.dryRunReport !== null) {
    const stored = batch.commitProgress;
    progress = {
      processed: stored === undefined ? 0 : stored.processed,
      total: batch.dryRunReport.mapped.length,
      complete: batch.status === 'committed',
    };
  }
  return {
    batchId: batch.batchId,
    status: batch.status,
    dryRun: batch.dryRunReport,
    reconciliation: batch.reconciliationReport,
    progress,
  };
}