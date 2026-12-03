/**
 * Memberships context — use case «پذیرش دعوت».
 *
 * جریان:
 * 1. هش کردن توکن دریافتی و یافتن دعوت (فقط هش در DB جست‌وجو می‌شود).
 * 2. بررسی وضعیت: یافت‌نشده / باطل‌شده / پذیرفته‌شده / منقضی.
 * 3. بررسی عضو تکراری و سپس ساخت عضویت فعال با نقش دعوت.
 * 4. علامت‌گذاری دعوت به‌عنوان پذیرفته‌شده.
 */

import {
  createMembership,
} from '../domain/membership.js';
import {
  acceptInvitation as acceptInvitationDomain,
  hashInvitationToken,
  isInvitationExpired,
} from '../domain/invitation.js';
import {
  AlreadyMemberError,
  InvitationAlreadyAcceptedError,
  InvitationExpiredError,
  InvitationNotFoundError,
  InvitationRevokedError,
} from '../domain/errors.js';
import type {
  Clock,
  IdGenerator,
  InvitationRepository,
  MembershipRepository,
} from './ports.js';

/** وابستگی‌های use case پذیرش دعوت. */
export interface AcceptInvitationDeps {
  membershipRepository: MembershipRepository;
  invitationRepository: InvitationRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface AcceptInvitationInput {
  /** توکن خام دعوت (از لینک دعوت). */
  token: string;
  /** کاربر پذیرنده (باید احراز هویت شده باشد). */
  userId: string;
}

/** خروجی use case. */
export interface AcceptInvitationOutput {
  membershipId: string;
  organizationId: string;
  role: string;
}

/** اجرای use case پذیرش دعوت. */
export async function acceptInvitation(
  deps: AcceptInvitationDeps,
  input: AcceptInvitationInput,
): Promise<AcceptInvitationOutput> {
  const now = deps.clock.now();
  const tokenHash = hashInvitationToken(input.token);

  const invitation = await deps.invitationRepository.findByTokenHash(tokenHash);
  if (invitation === null) {
    throw new InvitationNotFoundError();
  }
  if (invitation.revokedAt !== null) {
    throw new InvitationRevokedError();
  }
  if (invitation.acceptedAt !== null) {
    throw new InvitationAlreadyAcceptedError();
  }
  if (isInvitationExpired(invitation, now)) {
    throw new InvitationExpiredError();
  }

  const existing = await deps.membershipRepository.findByOrganizationAndUser(
    invitation.organizationId,
    input.userId,
  );
  if (existing !== null && existing.status === 'active') {
    throw new AlreadyMemberError(invitation.phone);
  }

  const membership = createMembership({
    id: deps.idGenerator.generate(),
    organizationId: invitation.organizationId,
    userId: input.userId,
    role: invitation.role,
    status: 'active',
    invitedBy: invitation.createdBy,
    invitedAt: invitation.createdAt,
    acceptedAt: now,
    createdAt: now,
  });
  await deps.membershipRepository.create(membership);

  await deps.invitationRepository.update(acceptInvitationDomain(invitation, now));

  return {
    membershipId: membership.id,
    organizationId: membership.organizationId,
    role: membership.role,
  };
}
