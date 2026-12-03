/**
 * Memberships context — use case «حذف عضو از سازمان».
 *
 * قواعد:
 * - فرستنده باید مجوز `member:remove` داشته باشد.
 * - owner سازمان قابل حذف نیست.
 * - حذف نرم است (status = removed) تا تاریخچه حفظ شود.
 */

import {
  removeMembership,
  MembershipRole,
} from '../domain/membership.js';
import {
  CannotRemoveOwnerError,
  MembershipNotFoundError,
} from '../domain/errors.js';
import { Permission, assertPermission } from '../domain/rbac.js';
import type {
  Clock,
  MembershipRepository,
} from './ports.js';

/** وابستگی‌های use case حذف عضو. */
export interface RemoveMemberDeps {
  membershipRepository: MembershipRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface RemoveMemberInput {
  organizationId: string;
  requesterUserId: string;
  targetUserId: string;
}

/** خروجی use case. */
export interface RemoveMemberOutput {
  membershipId: string;
  userId: string;
  status: string;
}

/** اجرای use case حذف عضو. */
export async function removeMember(
  deps: RemoveMemberDeps,
  input: RemoveMemberInput,
): Promise<RemoveMemberOutput> {
  const now = deps.clock.now();

  const requester = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.requesterUserId,
  );
  if (requester === null || requester.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.requesterUserId);
  }
  assertPermission(requester.role, Permission.MemberRemove);

  const target = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.targetUserId,
  );
  if (target === null) {
    throw new MembershipNotFoundError(input.organizationId, input.targetUserId);
  }
  if (target.role === MembershipRole.Owner) {
    throw new CannotRemoveOwnerError();
  }

  const updated = removeMembership(target, now);
  await deps.membershipRepository.update(updated);

  return {
    membershipId: updated.id,
    userId: updated.userId,
    status: updated.status,
  };
}
