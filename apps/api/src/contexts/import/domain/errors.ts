/**
 * Import context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context import. */
export class ImportError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ImportError';
  }
}

/** قالب فایل ورودی شناخته نشد (نه از روی mime و نه از روی پسوند). */
export class UnknownFormatError extends ImportError {
  constructor(mime?: string, filename?: string) {
    super(
      'UNKNOWN_FORMAT',
      `قالب فایل ورودی شناخته نشد (mime: ${mime ?? 'نامشخص'}، filename: ${filename ?? 'نامشخص'}). قالب‌های پشتیبانی‌شده: csv، xlsx، json.`,
      400,
    );
  }
}

/** batch ایمپورت یافت نشد. */
export class ImportBatchNotFoundError extends ImportError {
  constructor(batchId: string) {
    super('IMPORT_BATCH_NOT_FOUND', `batch ایمپورت یافت نشد: ${batchId}`, 404);
  }
}

/** نگاشت ستون‌ها نامعتبر است (mapping wizard). */
export class InvalidMappingError extends ImportError {
  constructor(message: string) {
    super('INVALID_MAPPING', message, 400);
    this.name = 'InvalidMappingError';
  }
}

/** پروفایل نگاشت یافت نشد. */
export class MappingNotFoundError extends ImportError {
  constructor(id: string) {
    super('MAPPING_NOT_FOUND', 'پروفایل نگاشت یافت نشد: ' + id, 404);
    this.name = 'MappingNotFoundError';
  }
}

/** هدر سازمان (tenant) الزامی است. */
export class TenantRequiredError extends ImportError {
  constructor() {
    super('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
}

/** payload ورودی قابل تجزیه نیست (مثلاً JSON نامعتبر یا XLSX خراب). */
export class InvalidIntakePayloadError extends ImportError {
  constructor(message: string) {
    super('INVALID_INTAKE_PAYLOAD', message, 400);
  }
}
