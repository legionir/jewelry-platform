/**
 * Memberships context — use case «تغییر نقش عضو».
 *
 * قواعد:
 * - فرستنده باید مجوز `member:role_change` داشته باشد.
 * - نقش owner قابل تغییر نیست (انتقال مالکیت در فاز بعدی).
 */

import {
  changeRole,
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

/** وابستگی‌های use case تغییر نقش. */
export interface ChangeRoleDeps {
  membershipRepository: MembershipRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface ChangeRoleInput {
  organizationId: string;
  requesterUserId: string;
  /** کاربری که نقشش تغییر می‌کند. */
  targetUserId: string;
  role: MembershipRole;
}

/** خروجی use case. */
export interface ChangeRoleOutput {
  membershipId: string;
  userId: string;
  role: MembershipRole;
}

/** اجرای use case تغییر نقش. */
export async function changeMemberRole(
  deps: ChangeRoleDeps,
  input: ChangeRoleInput,
): Promise<ChangeRoleOutput> {
  const now = deps.clock.now();

  const requester = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.requesterUserId,
  );
  if (requester === null || requester.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.requesterUserId);
  }
  assertPermission(requester.role, Permission.MemberRoleChange);

  const target = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.targetUserId,
  );
  if (target === null || target.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.targetUserId);
  }
  if (target.role === MembershipRole.Owner) {
    throw new CannotRemoveOwnerError();
  }

  const updated = changeRole(target, input.role, now);
  await deps.membershipRepository.update(updated);

  return {
    membershipId: updated.id,
    userId: updated.userId,
    role: updated.role,
  };
}
