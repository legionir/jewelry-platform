/**
 * Notifications context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context notifications. */
export class NotificationError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'NotificationError';
  }
}

/** اعلان یافت نشد. */
export class NotificationNotFoundError extends NotificationError {
  constructor(id: string) {
    super('NOTIFICATION_NOT_FOUND', `اعلان یافت نشد: ${id}`, 404);
  }
}

/** نوع اعلان نامعتبر است. */
export class InvalidNotificationTypeError extends NotificationError {
  constructor(value: string) {
    super('INVALID_NOTIFICATION_TYPE', `نوع اعلان نامعتبر است: ${value}`);
  }
}

/** قالب اعلان برای نوع داده‌شده یافت نشد. */
export class TemplateNotFoundError extends NotificationError {
  constructor(type: string) {
    super('TEMPLATE_NOT_FOUND', `قالب اعلان یافت نشد: ${type}`, 404);
  }
}