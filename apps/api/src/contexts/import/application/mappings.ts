/**
 * Import context — use caseهای پروفایل نگاشت (mapping wizard).
 *
 * ذخیره با نام یکتا در هر سازمان است: ثبت دوباره همان نام، پروفایل موجود را
 * به‌روزرسانی می‌کند تا ویزارد بتواند نگاشت را اصلاح و دوباره اجرا کند.
 */

import { createMapping, type ImportMapping } from '../domain/mapping.js';
import { MappingNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, ImportMappingRepository } from './ports.js';

/** وابستگی‌های use caseهای نگاشت. */
export interface MappingDeps {
  mappingRepository: ImportMappingRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی ذخیره پروفایل نگاشت. */
export interface SaveMappingInput {
  organizationId: string;
  name: string;
  format: string;
  columnMap: Record<string, string>;
}

/** ذخیره (ایجاد یا به‌روزرسانی بر اساس نام) پروفایل نگاشت. */
export async function saveMappingUseCase(
  deps: MappingDeps,
  input: SaveMappingInput,
): Promise<ImportMapping> {
  const existing = await deps.mappingRepository.findByName(
    input.organizationId,
    input.name.trim(),
  );
  const now = deps.clock.now();
  if (existing === null) {
    const mapping = createMapping({
      id: deps.idGenerator.generate(),
      organizationId: input.organizationId,
      name: input.name,
      format: input.format,
      columnMap: input.columnMap,
      now,
    });
    return deps.mappingRepository.save(mapping);
  }
  const validated = createMapping({
    id: existing.id,
    organizationId: existing.organizationId,
    name: input.name,
    format: input.format,
    columnMap: input.columnMap,
    now,
  });
  const updated: ImportMapping = {
    ...existing,
    name: validated.name,
    format: validated.format,
    columnMap: validated.columnMap,
    updatedAt: now,
  };
  return deps.mappingRepository.save(updated);
}

/** فهرست پروفایل‌های نگاشت سازمان. */
export async function listMappingsUseCase(
  deps: { mappingRepository: ImportMappingRepository },
  organizationId: string,
): Promise<ImportMapping[]> {
  return deps.mappingRepository.listByOrganization(organizationId);
}

/** حذف پروفایل نگاشت. */
export async function deleteMappingUseCase(
  deps: { mappingRepository: ImportMappingRepository },
  input: { organizationId: string; id: string },
): Promise<void> {
  const existing = await deps.mappingRepository.findById(input.organizationId, input.id);
  if (existing === null) {
    throw new MappingNotFoundError(input.id);
  }
  await deps.mappingRepository.delete(input.organizationId, input.id);
}