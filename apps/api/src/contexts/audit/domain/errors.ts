/**
 * Audit context — خطاهای دامنه‌ای.
 * هر خطا یک code پایدار دارد که در پاسخ استاندارد {error:{code,message}} برمی‌گردد.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه‌ی context audit. */
export class AuditError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'AuditError';
  }
}

/** خطا در نوشتن رویداد حسابرسی (500). */
export class AuditWriteError extends AuditError {
  constructor(message = 'نوشتن رویداد حسابرسی با خطا مواجه شد.') {
    super('AUDIT_WRITE_ERROR', message, 500);
    this.name = 'AuditWriteError';
  }
}
