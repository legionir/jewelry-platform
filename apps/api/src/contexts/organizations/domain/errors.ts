/**
 * Organizations context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context organizations. */
export class OrganizationError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'OrganizationError';
  }
}

/** نام سازمان نامعتبر (خالی یا خارج از بازه مجاز). */
export class InvalidOrganizationNameError extends OrganizationError {
  constructor() {
    super('INVALID_ORGANIZATION_NAME', 'نام سازمان نامعتبر است.');
  }
}

/** slug نامعتبر (فقط حروف کوچک، اعداد و خط تیره مجاز است). */
export class InvalidSlugError extends OrganizationError {
  constructor(slug: string) {
    super('INVALID_SLUG', `شناسه سازمان نامعتبر است: ${slug}`);
  }
}

/** slug تکراری — هر slug باید یکتا باشد. */
export class DuplicateSlugError extends OrganizationError {
  constructor(slug: string) {
    super('DUPLICATE_SLUG', `شناسه سازمان قبلاً استفاده شده است: ${slug}`, 409);
  }
}

/** سازمان یافت نشد. */
export class OrganizationNotFoundError extends OrganizationError {
  constructor(id: string) {
    super('ORGANIZATION_NOT_FOUND', `سازمان یافت نشد: ${id}`, 404);
  }
}

/** شعبه یافت نشد. */
export class LocationNotFoundError extends OrganizationError {
  constructor(id: string) {
    super('LOCATION_NOT_FOUND', `شعبه یافت نشد: ${id}`, 404);
  }
}

/** نام شعبه نامعتبر. */
export class InvalidLocationNameError extends OrganizationError {
  constructor() {
    super('INVALID_LOCATION_NAME', 'نام شعبه نامعتبر است.');
  }
}

/** وضعیت سازمان خارج از مجموعه مجاز. */
export class InvalidOrganizationStatusError extends OrganizationError {
  constructor(status: string) {
    super('INVALID_ORGANIZATION_STATUS', `وضعیت سازمان نامعتبر است: ${status}`);
  }
}

/** نوع سازمان خارج از مجموعه مجاز. */
export class InvalidOrganizationTypeError extends OrganizationError {
  constructor(type: string) {
    super('INVALID_ORGANIZATION_TYPE', `نوع سازمان نامعتبر است: ${type}`);
  }
}

/** قابلیت خارج از مجموعه مجاز. */
export class InvalidCapabilityError extends OrganizationError {
  constructor(capability: string) {
    super('INVALID_CAPABILITY', `قابلیت نامعتبر است: ${capability}`);
  }
}
