/**
 * Outbox context — خطاهای دامنه‌ای.
 * هر خطا یک code پایدار دارد که در پاسخ استاندارد {error:{code,message}} برمی‌گردد.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه‌ی context outbox. */
export class OutboxError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'OutboxError';
  }
}

/** خطای پایه‌ی context inbox. */
export class InboxError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'InboxError';
  }
}
