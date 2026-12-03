/**
 * Memberships context — use case «باطل کردن دعوت».
 * فقط فرستنده‌ای که مجوز `member:invite` دارد می‌تواند دعوت را باطل کند.
 */

import { revokeInvitation as revokeInvitationDomain } from '../domain/invitation.js';
import {
  InvitationNotFoundError,
  MembershipNotFoundError,
} from '../domain/errors.js';
import { Permission, assertPermission } from '../domain/rbac.js';
import type {
  Clock,
  InvitationRepository,
  MembershipRepository,
} from './ports.js';

/** وابستگی‌های use case باطل کردن دعوت. */
export interface RevokeInvitationDeps {
  membershipRepository: MembershipRepository;
  invitationRepository: InvitationRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface RevokeInvitationInput {
  organizationId: string;
  requesterUserId: string;
  invitationId: string;
}

/** خروجی use case. */
export interface RevokeInvitationOutput {
  invitationId: string;
  revoked: boolean;
}

/** اجرای use case باطل کردن دعوت. */
export async function revokeInvitation(
  deps: RevokeInvitationDeps,
  input: RevokeInvitationInput,
): Promise<RevokeInvitationOutput> {
  const now = deps.clock.now();

  const requester = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.requesterUserId,
  );
  if (requester === null || requester.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.requesterUserId);
  }
  assertPermission(requester.role, Permission.MemberInvite);

  const invitation = await deps.invitationRepository.findById(input.invitationId);
  if (
    invitation === null ||
    invitation.organizationId !== input.organizationId
  ) {
    throw new InvitationNotFoundError();
  }

  await deps.invitationRepository.update(revokeInvitationDomain(invitation, now));

  return { invitationId: invitation.id, revoked: true };
}
