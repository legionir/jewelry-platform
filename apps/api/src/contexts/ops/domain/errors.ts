/**
 * Ops context — خطاهای دامنه‌ای.
 *
 * همه خطاها از DomainError سراسری مشتق می‌شوند تا error handler سراسری آن‌ها
 * را با پاسخ استاندارد {error:{code,message}} نگاشت کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه ops. */
export class OpsError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'OpsError';
  }
}

/** خطای snapshot پیدا نشد (404). */
export class SnapshotNotFoundError extends OpsError {
  constructor(id: string) {
    super('SNAPSHOT_NOT_FOUND', `snapshot پیدا نشد: ${id}`, 404);
    this.name = 'SnapshotNotFoundError';
  }
}

/** خطای restore ناموفق. */
export class RestoreFailedError extends OpsError {
  constructor(reason: string) {
    super('RESTORE_FAILED', `بازیابی ناموفق بود: ${reason}`, 409);
    this.name = 'RestoreFailedError';
  }
}

/** خطای سطح لاگ نامعتبر. */
export class InvalidLogLevelError extends OpsError {
  constructor(level: string) {
    super('INVALID_LOG_LEVEL', `سطح لاگ نامعتبر است: ${level}`);
    this.name = 'InvalidLogLevelError';
  }
}
