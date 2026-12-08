/**
 * Import context — use case «dry-run intake».
 *
 * فایل ورودی (CSV/XLSX/JSON) با adapter registry تجزیه می‌شود، رکوردها به
 * تعاریف catalog (designId/skuCode) نگاشت می‌شوند و گزارش JSON از
 * valid/invalid/skipped و خطاهای سطری تولید می‌شود — بدون هیچ تغییر پایدار.
 *
 * فیلدهای الزامی هر رکورد: skuCode و designId (یا familyId به‌عنوان کلید
 * جایگزین طرح). رکورد بدون فیلد الزامی skipped و در گزارش missing-required-field
 * ثبت می‌شود.
 */

import type {
  DesignRepository,
  FamilyRepository,
  SkuRepository,
} from '../../catalog/application/ports.js';
import { applyColumnMap, validateColumnMap } from '../domain/mapping.js';
import { InvalidMappingError, MappingNotFoundError } from '../domain/errors.js';
import type { ImportMappingRepository } from './ports.js';
import type {
  DryRunReport,
  ImportRowError,
  MappedSkuRecord,
  RawRecord,
} from '../domain/import-batch.js';
import { isValidSkuCode } from '../../catalog/domain/sku.js';

/** وابستگی‌های use case dry-run. */
export interface DryRunDeps {
  designRepository: DesignRepository;
  familyRepository: FamilyRepository;
  skuRepository: SkuRepository;
  /** اختیاری: برای mapping_id (ویزارد نگاشت). */
  mappingRepository?: ImportMappingRepository | undefined;
  parseIntake(content: string, mime?: string, filename?: string): {
    format: string;
    records: RawRecord[];
  };
}

/** ورودی use case dry-run. */
export interface DryRunInput {
  organizationId: string;
  batchId: string;
  content: string;
  mime?: string;
  filename?: string;
  /** شناسه پروفایل نگاشت ذخیره‌شده (یا columnMap مستقیم). */
  mappingId?: string | undefined;
  columnMap?: Record<string, string> | undefined;
}

/** استخراج مقدار رشته‌ای از رکورد خام (string یا number). */
function readString(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

/** اجرای use case dry-run (بدون تغییر پایدار). */
export async function dryRunImportUseCase(
  deps: DryRunDeps,
  input: DryRunInput,
): Promise<DryRunReport> {
  const { format, records } = deps.parseIntake(input.content, input.mime, input.filename);

  // ویزارد نگاشت: mapping_id ذخیره‌شده یا columnMap مستقیم (اولویت با mapping_id).
  let columnMap: Record<string, string> | null = null;
  if (input.mappingId !== undefined) {
    if (deps.mappingRepository === undefined) {
      throw new InvalidMappingError('پروفایل نگاشت در دسترس نیست.');
    }
    const mapping = await deps.mappingRepository.findById(input.organizationId, input.mappingId);
    if (mapping === null) {
      throw new MappingNotFoundError(input.mappingId);
    }
    columnMap = mapping.columnMap;
  } else if (input.columnMap !== undefined) {
    validateColumnMap(input.columnMap);
    columnMap = input.columnMap;
  }

  const rowErrors: ImportRowError[] = [];
  const mapped: MappedSkuRecord[] = [];
  const seenSku = new Set<string>();
  let invalid = 0;
  let skipped = 0;

  for (const record of records) {
    const data = columnMap === null ? record.data : applyColumnMap(record.data, columnMap);
    const skuCode = readString(data, 'skuCode') ?? readString(data, 'sku_code');
    const designId =
      readString(data, 'designId') ?? readString(data, 'design_id');
    const familyId =
      readString(data, 'familyId') ?? readString(data, 'family_id');
    const barcode = readString(data, 'barcode');
    const description = readString(data, 'description');

    if (skuCode === undefined || (designId === undefined && familyId === undefined)) {
      skipped += 1;
      rowErrors.push({
        row: record.row,
        code: 'MISSING_REQUIRED_FIELD',
        message:
          skuCode === undefined
            ? 'فیلد الزامی skuCode وجود ندارد.'
            : 'فیلد الزامی designId (یا familyId) وجود ندارد.',
      });
      continue;
    }

    if (!isValidSkuCode(skuCode)) {
      invalid += 1;
      rowErrors.push({
        row: record.row,
        code: 'INVALID_SKU_CODE',
        message: `کد SKU نامعتبر است: ${skuCode}`,
      });
      continue;
    }

    // نگاشت به تعاریف catalog: اول designId مستقیم، سپس familyId به‌عنوان کلید
    // جایگزین (شناسه یا کد خانواده؛ اولین طرح آن خانواده).
    let design = null;
    if (designId !== undefined) {
      design = await deps.designRepository.findById(input.organizationId, designId);
    } else if (familyId !== undefined) {
      let family = await deps.familyRepository.findById(input.organizationId, familyId);
      if (family === null) {
        family = await deps.familyRepository.findByCode(input.organizationId, familyId);
      }
      if (family !== null) {
        const familyDesigns = await deps.designRepository.listByOrganization(
          input.organizationId,
          family.id,
        );
        design = familyDesigns[0] ?? null;
      }
    }
    if (design === null) {
      invalid += 1;
      rowErrors.push({
        row: record.row,
        code: 'MAPPING_MISS',
        message: `طرح برای نگاشت یافت نشد (designId: ${designId ?? '-'}، familyId: ${familyId ?? '-'}).`,
      });
      continue;
    }

    // بررسی duplicate در catalog موجود (برای شفافیت dry-run؛ commit هم بررسی می‌کند).
    const existingSku = await deps.skuRepository.findBySkuCode(input.organizationId, skuCode);
    if (existingSku !== null) {
      invalid += 1;
      rowErrors.push({
        row: record.row,
        code: 'DUPLICATE_SKU_CODE',
        message: `کد SKU قبلاً در catalog وجود دارد: ${skuCode}`,
      });
      continue;
    }

    // تکراری درون همین فایل: دومین occurrence به بعد invalid است.
    if (seenSku.has(skuCode)) {
      invalid += 1;
      rowErrors.push({
        row: record.row,
        code: 'DUPLICATE_IN_BATCH',
        message: `کد SKU در همین فایل تکراری است: ${skuCode}`,
      });
      continue;
    }
    seenSku.add(skuCode);

    mapped.push({
      row: record.row,
      organizationId: input.organizationId,
      designId: design.id,
      skuCode,
      barcode: barcode ?? null,
      description: description ?? '',
    });
  }

  return {
    batchId: input.batchId,
    organizationId: input.organizationId,
    format,
    totalRows: records.length,
    valid: mapped.length,
    invalid,
    skipped,
    rowErrors,
    mapped,
  };
}
