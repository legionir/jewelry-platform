/**
 * Network context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context network. */
export class NetworkError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'NetworkError';
  }
}

/** رابطه یافت نشد (یا در دید سازمان جاری نیست). */
export class RelationshipNotFoundError extends NetworkError {
  constructor(id: string) {
    super('RELATIONSHIP_NOT_FOUND', `رابطه یافت نشد: ${id}`, 404);
  }
}

/** درخواست رابطه نامعتبر است (نوع نامعتبر، حالت نامعتبر، گذار نامجاز). */
export class InvalidRelationshipError extends NetworkError {
  constructor(message: string) {
    super('INVALID_RELATIONSHIP', message, 400);
  }
}

/** سازمان نمی‌تواند با خودش رابطه بسازد. */
export class SelfRelationshipError extends NetworkError {
  constructor(organizationId: string) {
    super(
      'SELF_RELATIONSHIP',
      `سازمان ${organizationId} نمی‌تواند با خودش رابطه بسازد.`,
      400,
    );
  }
}

/** رابطه تکراری بین همین دو سازمان وجود دارد. */
export class AlreadyRelatedError extends NetworkError {
  constructor(fromOrganizationId: string, toOrganizationId: string) {
    super(
      'ALREADY_RELATED',
      `رابطه‌ای بین ${fromOrganizationId} و ${toOrganizationId} قبلاً وجود دارد.`,
      409,
    );
  }
}

/** consent یافت نشد. */
export class ConsentNotFoundError extends NetworkError {
  constructor(id: string) {
    super('CONSENT_NOT_FOUND', `موافقت اشتراک داده یافت نشد: ${id}`, 404);
  }
}

/** consent لغو شده است؛ دسترسی داده قطع است. */
export class ConsentRevokedError extends NetworkError {
  constructor(id: string) {
    super('CONSENT_REVOKED', `موافقت اشتراک داده لغو شده است: ${id}`, 403);
  }
}

/** consent منقضی شده است. */
export class ConsentExpiredError extends NetworkError {
  constructor(id: string) {
    super('CONSENT_EXPIRED', `موافقت اشتراک داده منقضی شده است: ${id}`, 403);
  }
}

/** فقط مالک داده می‌تواند consent صادر یا لغو کند. */
export class NotDataOwnerError extends NetworkError {
  constructor(organizationId: string, ownerOrganizationId: string) {
    super(
      'NOT_DATA_OWNER',
      `سازمان ${organizationId} مالک داده نیست (مالک: ${ownerOrganizationId}).`,
      403,
    );
  }
}