/**
 * Import context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Fastify یا کتابخانه XLSX ندارد؛
 * پیاده‌سازی این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با
 * نسخه in-memory جایگزین می‌شود.
 */

import type { ImportBatch } from '../domain/import-batch.js';
import type { ImportMapping } from '../domain/mapping.js';

/** پورت ذخیره batchهای ایمپورت (برای idempotency بر پایه batchId). */
export interface ImportBatchRepository {
  findByBatchId(organizationId: string, batchId: string): Promise<ImportBatch | null>;
  create(batch: ImportBatch): Promise<ImportBatch>;
  update(batch: ImportBatch): Promise<ImportBatch>;
}

/** پورت ذخیره پروفایل‌های نگاشت ستون‌ها (mapping wizard). */
export interface ImportMappingRepository {
  findById(organizationId: string, id: string): Promise<ImportMapping | null>;
  findByName(organizationId: string, name: string): Promise<ImportMapping | null>;
  listByOrganization(organizationId: string): Promise<ImportMapping[]>;
  save(mapping: ImportMapping): Promise<ImportMapping>;
  delete(organizationId: string, id: string): Promise<boolean>;
}

/** تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}