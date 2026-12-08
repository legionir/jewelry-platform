/**
 * Authorization context - domain errors.
 */
import { DomainError } from '../../../plugins/error-handler.js';

export class AuthorizationError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'AuthorizationError';
  }
}

export class AuthorizationForbiddenError extends AuthorizationError {
  constructor(role: string, permission: string) {
    super(
      'AUTHORIZATION_FORBIDDEN',
      'نقش ' + role + ' مجوز ' + permission + ' را ندارد.',
      403,
    );
  }
}

export class ApprovalNotFoundError extends AuthorizationError {
  constructor(id: string) {
    super('APPROVAL_NOT_FOUND', 'تاییدیه یافت نشد: ' + id, 404);
  }
}

export class ApprovalStateError extends AuthorizationError {
  constructor(message: string) {
    super('APPROVAL_STATE', message, 409);
  }
}

export class SelfApprovalError extends AuthorizationError {
  constructor() {
    super(
      'SELF_APPROVAL_FORBIDDEN',
      'درخواست‌کننده نمی‌تواند تاییدکننده همان درخواست باشد (قاعده دو نفره).',
      403,
    );
  }
}

export class InvalidApprovalError extends AuthorizationError {
  constructor(message: string, statusCode = 422) {
    super('INVALID_APPROVAL', message, statusCode);
  }
}
