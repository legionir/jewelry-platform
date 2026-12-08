/**
 * Documents context — domain errors.
 */
import { DomainError } from '../../../plugins/error-handler.js';

export class DocumentsError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'DocumentsError';
  }
}

export class DocumentNotFoundError extends DocumentsError {
  constructor(type: string, id: string) {
    super(type.toUpperCase() + '_NOT_FOUND', 'سند «' + type + '» یافت نشد: ' + id, 404);
  }
}

export class DuplicateDocumentCodeError extends DocumentsError {
  constructor(type: string, code: string) {
    super('DUPLICATE_DOCUMENT_CODE', 'کد «' + code + '» برای «' + type + '» در این سازمان تکراری است.', 409);
  }
}

export class InvalidTemplateError extends DocumentsError {
  constructor(message: string) {
    super('INVALID_TEMPLATE', message, 422);
  }
}

export class InvalidOwnerError extends DocumentsError {
  constructor(message: string) {
    super('INVALID_OWNER', message, 422);
  }
}

export class InvalidFileNameError extends DocumentsError {
  constructor(fileName: string) {
    super('INVALID_FILE_NAME', 'نام فایل نامعتبر است: ' + fileName, 422);
  }
}

export class InvalidMimeTypeError extends DocumentsError {
  constructor(mimeType: string) {
    super('INVALID_MIME_TYPE', 'نوع فایل مجاز نیست: ' + mimeType, 422);
  }
}

export class FileTooLargeError extends DocumentsError {
  constructor(sizeBytes: number) {
    super('FILE_TOO_LARGE', 'حجم فایل بیش از حد مجاز است: ' + sizeBytes, 422);
  }
}

export class IdempotencyConflictError extends DocumentsError {
  constructor(key: string) {
    super('IDEMPOTENCY_CONFLICT', 'کلید idempotency تکراری با محتوای متفاوت: ' + key, 409);
  }
}
