/**
 * Memberships context — خطاهای دامنه‌ای.
 * هر خطا یک code پایدار دارد که در پاسخ استاندارد {error:{code,message}} برمی‌گردد.
 */

import { DomainError } from '../../../plugins/error-handler.js';
import type { MembershipRole } from './membership.js';
import type { Permission } from './rbac.js';

/** خطای پایه‌ی context memberships. */
export class MembershipError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'MembershipError';
  }
}

/** عضو موردنظر در سازمان یافت نشد. */
export class MembershipNotFoundError extends MembershipError {
  constructor(organizationId?: string, userId?: string) {
    const suffix =
      organizationId !== undefined && userId !== undefined
        ? ` (${userId} در سازمان ${organizationId})`
        : '';
    super('MEMBERSHIP_NOT_FOUND', `عضویت موردنظر یافت نشد${suffix}.`, 404);
  }
}

/** کاربر از قبل عضو سازمان است. */
export class AlreadyMemberError extends MembershipError {
  constructor(phone: string) {
    super('ALREADY_MEMBER', `کاربر با شماره ${phone} از قبل عضو سازمان است.`, 409);
  }
}

/** دعوت موردنظر یافت نشد یا توکن نامعتبر است. */
export class InvitationNotFoundError extends MembershipError {
  constructor() {
    super('INVITATION_NOT_FOUND', 'دعوت موردنظر یافت نشد یا توکن نامعتبر است.', 404);
  }
}

/** دعوت منقضی شده است. */
export class InvitationExpiredError extends MembershipError {
  constructor() {
    super('INVITATION_EXPIRED', 'این دعوت منقضی شده است.', 410);
  }
}

/** دعوت قبلاً باطل شده است. */
export class InvitationRevokedError extends MembershipError {
  constructor() {
    super('INVITATION_REVOKED', 'این دعوت باطل شده است.', 409);
  }
}

/** دعوت قبلاً پذیرفته شده است. */
export class InvitationAlreadyAcceptedError extends MembershipError {
  constructor() {
    super('INVITATION_ALREADY_ACCEPTED', 'این دعوت قبلاً پذیرفته شده است.', 409);
  }
}

/** نقش فرستنده برای این عملیات کافی نیست (403). */
export class InsufficientRoleError extends MembershipError {
  constructor(role: MembershipRole, permission: Permission) {
    super(
      'INSUFFICIENT_ROLE',
      `نقش «${role}» مجوز «${permission}» را ندارد.`,
      403,
    );
  }
}

/** تلاش برای حذف یا تغییر نقش owner سازمان. */
export class CannotRemoveOwnerError extends MembershipError {
  constructor() {
    super(
      'CANNOT_REMOVE_OWNER',
      'مالک سازمان قابل حذف یا تغییر نقش نیست.',
      409,
    );
  }
}
