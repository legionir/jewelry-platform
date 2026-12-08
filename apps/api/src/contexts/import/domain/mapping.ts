/**
 * Import context — پروفایل نگاشت ستون‌ها (mapping wizard).
 *
 * هر پروفایل برای یک سازمان و یک قالب (csv/xlsx/json) مشخص می‌کند هر فیلد
 * هدف (skuCode/designId/...) از کدام ستون فایل خوانده شود. skuCode همیشه
 * الزامی است؛ ستون مبدا تکراری و فیلد هدف ناشناخته رد می‌شود.
 */

import { InvalidMappingError } from './errors.js';

/** فیلدهای هدف مجاز نگاشت. */
export const MAPPING_TARGET_FIELDS = [
  'skuCode',
  'designId',
  'familyId',
  'barcode',
  'description',
] as const;

export type MappingTargetField = (typeof MAPPING_TARGET_FIELDS)[number];

/** پروفایل نگاشت ذخیره‌شده. */
export interface ImportMapping {
  readonly id: string;
  readonly organizationId: string;
  name: string;
  format: string;
  columnMap: Record<string, string>;
  readonly createdAt: Date;
  updatedAt: Date;
}

/** اعتبارسنجی قالب پروفایل. */
export function validateMappingFormat(format: string): void {
  if (format !== 'csv') {
    if (format !== 'xlsx') {
      if (format !== 'json') {
        throw new InvalidMappingError('قالب پروفایل باید یکی از csv/xlsx/json باشد.');
      }
    }
  }
}

/** اعتبارسنجی columnMap: skuCode الزامی، بدون هدف ناشناخته یا مبدا تکراری. */
export function validateColumnMap(columnMap: Record<string, string>): void {
  const skuSource = columnMap['skuCode'];
  if (skuSource === undefined) {
    throw new InvalidMappingError('نگاشت فیلد الزامی skuCode مشخص نشده است.');
  }
  if (skuSource.trim().length === 0) {
    throw new InvalidMappingError('ستون مبدا skuCode خالی است.');
  }
  const seen = new Set<string>();
  for (const target of Object.keys(columnMap)) {
    if ((MAPPING_TARGET_FIELDS as readonly string[]).includes(target) === false) {
      throw new InvalidMappingError('فیلد هدف ناشناخته: ' + target);
    }
    const raw = columnMap[target];
    const source = (raw === undefined ? '' : raw).trim();
    if (source.length === 0) {
      throw new InvalidMappingError('ستون مبدا برای ' + target + ' خالی است.');
    }
    if (seen.has(source)) {
      throw new InvalidMappingError('ستون مبدا تکراری: ' + source);
    }
    seen.add(source);
  }
}

/** ساخت پروفایل نگاشت با اعتبارسنجی کامل. */
export function createMapping(input: {
  id: string;
  organizationId: string;
  name: string;
  format: string;
  columnMap: Record<string, string>;
  now: Date;
}): ImportMapping {
  const name = input.name.trim();
  if (name.length < 2) {
    throw new InvalidMappingError('نام پروفایل باید حداقل ۲ نویسه باشد.');
  }
  if (name.length > 100) {
    throw new InvalidMappingError('نام پروفایل حداکثر ۱۰۰ نویسه است.');
  }
  validateMappingFormat(input.format);
  validateColumnMap(input.columnMap);
  const columnMap: Record<string, string> = {};
  for (const target of Object.keys(input.columnMap)) {
    const raw = input.columnMap[target];
    columnMap[target] = (raw === undefined ? '' : raw).trim();
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    name,
    format: input.format,
    columnMap,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** اعمال columnMap روی رکورد خام: مقدار ستون مبدا روی فیلد هدف می‌نشیند. */
export function applyColumnMap(
  data: Record<string, unknown>,
  columnMap: Record<string, string>,
): Record<string, unknown> {
  const mapped: Record<string, unknown> = { ...data };
  for (const target of Object.keys(columnMap)) {
    const source = columnMap[target];
    if (source === undefined) {
      continue;
    }
    const value = data[source];
    if (value !== undefined) {
      mapped[target] = value;
    }
  }
  return mapped;
}