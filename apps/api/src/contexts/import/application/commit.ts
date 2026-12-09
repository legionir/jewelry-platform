/**
 * Import context — use case «commit ایمپورت» با idempotency بر پایه batchId
 * و اجرای چندمرحله‌ای قابل ازسرگیری (resumable).
 *
 * گیرچه دوباره‌پردازش: اگر batch با همان batchId قبلاً commit شده باشد، هیچ
 * تغییر پایدار دومی انجام نمی‌شود و همان گزارش reconciliation اول (به‌همراه
 * idempotentReplay=true) برگردانده می‌شود.
 *
 * commit فقط رکوردهای valid گزارش dry-run ذخیره‌شده برای همان batchId را
 * می‌سازد؛ اگر dry-run برای batchId وجود نداشته باشد، خطا می‌دهد (جریان
 * استاندارد: اول dry-run، بعد commit).
 *
 * ازسرگیری: با limit می‌توان commit را تکه‌تکه اجرا کرد. پیشرفت (کرسر +
 * شمارنده‌ها) در خود batch ذخیره می‌شود؛ فراخوانی بعدی از همان کرسر ادامه
 * می‌دهد. وقتی همه رکوردها پردازش شدند، batch به committed می‌رود و گزارش
 * نهایی reconciliation ساخته می‌شود.
 */

import { createSkuUseCase } from '../../catalog/application/create-sku.js';
import type { CreateSkuDeps } from '../../catalog/application/create-sku.js';
import type { CategoryRepository, SkuRepository, DesignRepository } from '../../catalog/application/ports.js';
import type {
  CommitProgress,
  DryRunReport,
  ImportBatch,
  ImportBatchStatus,
  ReconciliationReport,
} from '../domain/import-batch.js';
import { ImportBatchNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, ImportBatchRepository } from './ports.js';

/** وابستگی‌های use case commit. */
export interface CommitImportDeps {
  batchRepository: ImportBatchRepository;
  skuRepository: SkuRepository;
  designRepository: DesignRepository;
  categoryRepository: CategoryRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case commit. */
export interface CommitImportInput {
  organizationId: string;
  batchId: string;
  /** حداکثر رکورد برای این فراخوانی؛ بدون آن همه باقی‌مانده پردازش می‌شود. */
  limit?: number | undefined;
  /** دسته‌بندی پیش‌فرض رکوردهای قدیمیِ بدون دسته‌بندی (سازگار با dry-runهای پیشین). */
  defaultCategoryId?: string | undefined;
}

/** خروجی use case commit. */
export interface CommitImportOutput {
  batchId: string;
  reconciliation: ReconciliationReport;
  /** true یعنی اجرای دوباره بود و نتیجه ذخیره‌شده اول برگردانده شد. */
  idempotentReplay: boolean;
  /** true یعنی همه رکوردها پردازش و batch نهایی شده است. */
  complete: boolean;
}

function emptyProgress(): CommitProgress {
  return { processed: 0, created: 0, duplicates: 0, mappingMisses: 0, rowErrors: [] };
}

/** ساخت گزارش reconciliation از پیشرفت انباشته + شمارش dry-run. */
function buildReconciliation(
  batchId: string,
  organizationId: string,
  dryRunReport: DryRunReport,
  progress: CommitProgress,
): ReconciliationReport {
  return {
    batchId,
    organizationId,
    totalRows: dryRunReport.totalRows,
    created: progress.created,
    duplicates: progress.duplicates,
    missingRequiredField: dryRunReport.skipped,
    mappingMisses: progress.mappingMisses,
    skipped: dryRunReport.skipped,
    rowErrors: progress.rowErrors,
  };
}

/** اجرای use case commit با گیرچه idempotency و کرسر ازسرگیری. */
export async function commitImportUseCase(
  deps: CommitImportDeps,
  input: CommitImportInput,
): Promise<CommitImportOutput> {
  const existing = await deps.batchRepository.findByBatchId(
    input.organizationId,
    input.batchId,
  );

  // گیرچه دوباره‌پردازش: batch قبلاً commit شده — بدون تغییر پایدار دوم.
  if (
    existing !== null &&
    existing.status === ('committed' as ImportBatchStatus) &&
    existing.reconciliationReport !== null
  ) {
    return {
      batchId: existing.batchId,
      reconciliation: existing.reconciliationReport,
      idempotentReplay: true,
      complete: true,
    };
  }

  if (existing === null || existing.dryRunReport === null) {
    throw new ImportBatchNotFoundError(input.batchId);
  }

  const dryRunReport: DryRunReport = existing.dryRunReport;
  const createSkuDeps: CreateSkuDeps = {
    skuRepository: deps.skuRepository,
    designRepository: deps.designRepository,
    categoryRepository: deps.categoryRepository,
    idGenerator: deps.idGenerator,
    clock: deps.clock,
  };

  const previous: CommitProgress = existing.commitProgress ?? emptyProgress();
  const cursor = previous.processed;
  const remaining = dryRunReport.mapped.length - cursor;
  let chunk = remaining;
  if (input.limit !== undefined) {
    const wanted = Math.floor(input.limit);
    if (Number.isFinite(wanted) && wanted >= 1) {
      chunk = Math.min(wanted, remaining);
    }
  }
  const slice = dryRunReport.mapped.slice(cursor, cursor + chunk);

  const progress: CommitProgress = {
    processed: cursor,
    created: previous.created,
    duplicates: previous.duplicates,
    mappingMisses: previous.mappingMisses,
    rowErrors: [...previous.rowErrors],
  };

  for (const record of slice) {
    try {
      await createSkuUseCase(createSkuDeps, {
        organizationId: record.organizationId,
        designId: record.designId,
        categoryId: record.categoryId ?? input.defaultCategoryId ?? '',
        skuCode: record.skuCode,
        barcode: record.barcode,
        description: record.description,
      });
      progress.created += 1;
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'CREATE_FAILED';
      if (code === 'DUPLICATE_SKU_CODE') {
        progress.duplicates += 1;
      } else if (code === 'DESIGN_NOT_FOUND' || code === 'CATEGORY_NOT_FOUND') {
        progress.mappingMisses += 1;
      }
      progress.rowErrors.push({
        row: record.row,
        code,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    progress.processed += 1;
  }

  const complete = progress.processed >= dryRunReport.mapped.length;
  const reconciliation = buildReconciliation(
    existing.batchId,
    existing.organizationId,
    dryRunReport,
    progress,
  );

  const updated: ImportBatch = {
    batchId: existing.batchId,
    organizationId: existing.organizationId,
    status: (complete ? 'committed' : existing.status) as ImportBatchStatus,
    format: existing.format,
    createdAt: existing.createdAt,
    dryRunReport: existing.dryRunReport,
    commitProgress: progress,
    reconciliationReport: complete ? reconciliation : existing.reconciliationReport,
  };
  await deps.batchRepository.update(updated);

  return {
    batchId: updated.batchId,
    reconciliation,
    idempotentReplay: false,
    complete,
  };
}