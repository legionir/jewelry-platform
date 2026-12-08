/**
 * Reporting context — domain errors.
 */
import { DomainError } from '../../../plugins/error-handler.js';

export class ReportingError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ReportingError';
  }
}

export class ReportNotFoundError extends ReportingError {
  constructor(code: string) {
    super('REPORT_NOT_FOUND', 'گزارش یافت نشد: ' + code, 404);
  }
}

export class ExportJobNotFoundError extends ReportingError {
  constructor(id: string) {
    super('EXPORT_JOB_NOT_FOUND', 'خروجی یافت نشد: ' + id, 404);
  }
}

export class InvalidReportParamsError extends ReportingError {
  constructor(message: string) {
    super('INVALID_REPORT_PARAMS', message, 422);
  }
}

export class ExportConflictError extends ReportingError {
  constructor(key: string) {
    super('EXPORT_CONFLICT', 'کلید idempotency تکراری با محتوای متفاوت: ' + key, 409);
  }
}

export class ProjectionTooLargeError extends ReportingError {
  constructor() {
    super('PROJECTION_TOO_LARGE', 'حجم projection بیش از حد مجاز است.', 422);
  }
}
