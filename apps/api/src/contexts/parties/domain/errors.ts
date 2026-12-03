/**
 * Parties context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context parties. */
export class PartyError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'PartyError';
  }
}

/** طرف حساب یافت نشد. */
export class PartyNotFoundError extends PartyError {
  constructor(id: string) {
    super('PARTY_NOT_FOUND', `طرف حساب یافت نشد: ${id}`, 404);
  }
}

/** نوع طرف حساب نامعتبر. */
export class InvalidPartyTypeError extends PartyError {
  constructor(type: string) {
    super('INVALID_PARTY_TYPE', `نوع طرف حساب نامعتبر است: ${type}`, 400);
  }
}

/** مخاطب یافت نشد. */
export class ContactNotFoundError extends PartyError {
  constructor(id: string) {
    super('CONTACT_NOT_FOUND', `مخاطب یافت نشد: ${id}`, 404);
  }
}

/** سند یافت نشد. */
export class DocumentNotFoundError extends PartyError {
  constructor(id: string) {
    super('DOCUMENT_NOT_FOUND', `سند یافت نشد: ${id}`, 404);
  }
}

/** نوع MIME مجاز نیست. */
export class InvalidMimeTypeError extends PartyError {
  constructor(mimeType: string) {
    super('INVALID_MIME_TYPE', `نوع فایل مجاز نیست: ${mimeType}`, 400);
  }
}

/** حجم فایل از حد مجاز بیشتر است. */
export class FileTooLargeError extends PartyError {
  constructor(sizeBytes: number, maxBytes: number) {
    super(
      'FILE_TOO_LARGE',
      `حجم فایل ${sizeBytes} بایت از حد مجاز ${maxBytes} بایت بیشتر است.`,
      400,
    );
  }
}

/** نام فایل نامعتبر یا خطرناک است. */
export class InvalidFileNameError extends PartyError {
  constructor(fileName: string) {
    super('INVALID_FILE_NAME', `نام فایل نامعتبر است: ${fileName}`, 400);
  }
}

/** دسترسی به سند خصوصی مجاز نیست. */
export class DocumentAccessDeniedError extends PartyError {
  constructor(id: string) {
    super('DOCUMENT_ACCESS_DENIED', `دسترسی به سند ${id} مجاز نیست.`, 403);
  }
}

/** امضای URL نامعتبر یا منقضی شده است. */
export class InvalidSignatureError extends PartyError {
  constructor() {
    super('INVALID_SIGNATURE', 'امضای URL نامعتبر یا منقضی شده است.', 403);
  }
}
