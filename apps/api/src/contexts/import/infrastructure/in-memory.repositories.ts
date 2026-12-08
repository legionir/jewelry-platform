/**
 * Import context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { ImportBatch } from '../domain/import-batch.js';
import type { ImportMapping } from '../domain/mapping.js';
import type {
  ImportBatchRepository,
  ImportMappingRepository,
} from '../application/ports.js';

/** repository batchهای ایمپورت در حافظه. */
export class InMemoryImportBatchRepository implements ImportBatchRepository {
  private readonly batches = new Map<string, ImportBatch>();

  async findByBatchId(organizationId: string, batchId: string): Promise<ImportBatch | null> {
    const batch = this.batches.get(batchId);
    return batch !== undefined && batch.organizationId === organizationId ? batch : null;
  }

  async create(batch: ImportBatch): Promise<ImportBatch> {
    this.batches.set(batch.batchId, batch);
    return batch;
  }

  async update(batch: ImportBatch): Promise<ImportBatch> {
    this.batches.set(batch.batchId, batch);
    return batch;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(batchId: string): ImportBatch | undefined {
    return this.batches.get(batchId);
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.batches.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.batches.clear();
    for (const item of items as ImportBatch[]) {
      this.batches.set(item.batchId, item);
    }
  }
}

/** repository پروفایل‌های نگاشت در حافظه (کلید: id، یکتایی نام در سازمان). */
export class InMemoryImportMappingRepository implements ImportMappingRepository {
  private readonly mappings = new Map<string, ImportMapping>();

  async findById(organizationId: string, id: string): Promise<ImportMapping | null> {
    const mapping = this.mappings.get(id);
    return mapping !== undefined && mapping.organizationId === organizationId ? mapping : null;
  }

  async findByName(organizationId: string, name: string): Promise<ImportMapping | null> {
    for (const mapping of this.mappings.values()) {
      if (mapping.organizationId === organizationId && mapping.name === name) {
        return mapping;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<ImportMapping[]> {
    const items: ImportMapping[] = [];
    for (const mapping of this.mappings.values()) {
      if (mapping.organizationId === organizationId) {
        items.push(mapping);
      }
    }
    return items;
  }

  async save(mapping: ImportMapping): Promise<ImportMapping> {
    this.mappings.set(mapping.id, mapping);
    return mapping;
  }

  async delete(organizationId: string, id: string): Promise<boolean> {
    const existing = await this.findById(organizationId, id);
    if (existing === null) {
      return false;
    }
    this.mappings.delete(id);
    return true;
  }
}