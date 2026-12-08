/**
 * Platform-admin context — domain errors.
 */
import { DomainError } from '../../../plugins/error-handler.js';

export class PlatformAdminError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'PlatformAdminError';
  }
}

export class TenantNotFoundError extends PlatformAdminError {
  constructor(id: string) {
    super('TENANT_NOT_FOUND', 'مستاجر یافت نشد: ' + id, 404);
  }
}

export class InvalidTenantError extends PlatformAdminError {
  constructor(message: string) {
    super('INVALID_TENANT', message, 422);
  }
}

export class TenantStateError extends PlatformAdminError {
  constructor(message: string) {
    super('TENANT_STATE', message, 409);
  }
}

export class SupportTicketNotFoundError extends PlatformAdminError {
  constructor(id: string) {
    super('SUPPORT_TICKET_NOT_FOUND', 'تیکت پشتیبانی یافت نشد: ' + id, 404);
  }
}

export class InvalidSupportError extends PlatformAdminError {
  constructor(message: string) {
    super('INVALID_SUPPORT', message, 422);
  }
}

export class SupportStateError extends PlatformAdminError {
  constructor(message: string) {
    super('SUPPORT_STATE', message, 409);
  }
}

export class InvalidProviderError extends PlatformAdminError {
  constructor(message: string) {
    super('INVALID_PROVIDER', message, 422);
  }
}

export class ReplayNotFoundError extends PlatformAdminError {
  constructor(id: string) {
    super('OUTBOX_NOT_FOUND', 'پیام outbox یافت نشد: ' + id, 404);
  }
}
