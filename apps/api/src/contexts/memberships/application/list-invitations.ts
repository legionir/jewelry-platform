/**
 * Memberships context — use case «فهرست دعوت‌های سازمان».
 * نیازمند مجوز `member:read`.
 */

import {
  isInvitationPending,
  type Invitation,
} from '../domain/invitation.js';
import { MembershipNotFoundError } from '../domain/errors.js';
import { Permission, assertPermission } from '../domain/rbac.js';
import type {
  Clock,
  InvitationRepository,
  MembershipRepository,
} from './ports.js';

/** وابستگی‌های use case فهرست دعوت‌ها. */
export interface ListInvitationsDeps {
  membershipRepository: MembershipRepository;
  invitationRepository: InvitationRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface ListInvitationsInput {
  organizationId: string;
  requesterUserId: string;
  /** فقط دعوت‌های در انتظار (پیش‌فرض: همه). */
  pendingOnly?: boolean;
}

/** آیتم خروجی (بدون افشای هش توکن). */
export interface InvitationListItem {
  id: string;
  phone: string;
  role: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  pending: boolean;
  createdAt: Date;
}

/** خروجی use case. */
export interface ListInvitationsOutput {
  items: InvitationListItem[];
}

/** نگاشت entity دعوت به آیتم خروجی (بدون tokenHash). */
function toItem(invitation: Invitation, now: Date): InvitationListItem {
  return {
    id: invitation.id,
    phone: invitation.phone,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    acceptedAt: invitation.acceptedAt,
    revokedAt: invitation.revokedAt,
    pending: isInvitationPending(invitation, now),
    createdAt: invitation.createdAt,
  };
}

/** اجرای use case فهرست دعوت‌ها. */
export async function listInvitations(
  deps: ListInvitationsDeps,
  input: ListInvitationsInput,
): Promise<ListInvitationsOutput> {
  const now = deps.clock.now();

  const requester = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.requesterUserId,
  );
  if (requester === null || requester.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.requesterUserId);
  }
  assertPermission(requester.role, Permission.MemberRead);

  const invitations = await deps.invitationRepository.listByOrganization(
    input.organizationId,
    input.pendingOnly === true ? { pendingOnly: true } : undefined,
  );

  return { items: invitations.map((invitation) => toItem(invitation, now)) };
}
