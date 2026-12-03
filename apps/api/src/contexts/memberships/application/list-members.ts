/**
 * Memberships context — use case «فهرست اعضای سازمان».
 * نیازمند مجوز `member:read`.
 */

import type { Membership } from '../domain/membership.js';
import { MembershipNotFoundError } from '../domain/errors.js';
import { Permission, assertPermission } from '../domain/rbac.js';
import type {
  MembershipRepository,
} from './ports.js';

/** وابستگی‌های use case فهرست اعضا. */
export interface ListMembersDeps {
  membershipRepository: MembershipRepository;
}

/** ورودی use case. */
export interface ListMembersInput {
  organizationId: string;
  requesterUserId: string;
  /** نمایش اعضای حذف‌شده هم (پیش‌فرض: خیر). */
  includeRemoved?: boolean;
}

/** آیتم خروجی. */
export interface MemberListItem {
  id: string;
  userId: string;
  role: string;
  status: string;
  invitedBy: string | null;
  acceptedAt: Date | null;
  createdAt: Date;
}

/** خروجی use case. */
export interface ListMembersOutput {
  items: MemberListItem[];
}

/** نگاشت entity عضویت به آیتم خروجی. */
function toItem(membership: Membership): MemberListItem {
  return {
    id: membership.id,
    userId: membership.userId,
    role: membership.role,
    status: membership.status,
    invitedBy: membership.invitedBy,
    acceptedAt: membership.acceptedAt,
    createdAt: membership.createdAt,
  };
}

/** اجرای use case فهرست اعضا. */
export async function listMembers(
  deps: ListMembersDeps,
  input: ListMembersInput,
): Promise<ListMembersOutput> {
  const requester = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.requesterUserId,
  );
  if (requester === null || requester.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.requesterUserId);
  }
  assertPermission(requester.role, Permission.MemberRead);

  const memberships = await deps.membershipRepository.listByOrganization(
    input.organizationId,
    input.includeRemoved === true ? { includeRemoved: true } : undefined,
  );

  return { items: memberships.map(toItem) };
}
