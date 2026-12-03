/**
 * Public API of the `memberships` context.
 *
 * Other contexts may only import from this file, never from
 * `memberships/domain`, `memberships/application`,
 * `memberships/infrastructure` or `memberships/presentation` directly.
 */

export const MEMBERSHIPS_CONTEXT = 'memberships';

// domain — نقش‌ها و وضعیت‌ها
export {
  MembershipRole,
  MEMBERSHIP_ROLES,
  MembershipStatus,
} from './domain/membership.js';
export type { Membership, CreateMembershipInput } from './domain/membership.js';
export {
  createMembership,
  isMembershipActive,
  changeRole,
  suspendMembership,
  reactivateMembership,
  removeMembership,
} from './domain/membership.js';

// domain — دعوت‌ها
export { INVITATION_TTL_MS } from './domain/invitation.js';
export type { Invitation, CreateInvitationInput } from './domain/invitation.js';
export {
  generateInvitationToken,
  hashInvitationToken,
  createInvitation,
  isInvitationExpired,
  isInvitationPending,
} from './domain/invitation.js';

// domain — RBAC
export { Permission, ROLE_PERMISSIONS } from './domain/rbac.js';
export type { Permission as PermissionType } from './domain/rbac.js';
export {
  hasPermission,
  assertPermission,
  permissionsOf,
} from './domain/rbac.js';

// domain — خطاها
export {
  MembershipError,
  MembershipNotFoundError,
  AlreadyMemberError,
  InvitationNotFoundError,
  InvitationExpiredError,
  InvitationAlreadyAcceptedError,
  InvitationRevokedError,
  InsufficientRoleError,
  CannotRemoveOwnerError,
} from './domain/errors.js';

// application — use caseها
export { inviteMember } from './application/invite-member.js';
export type {
  InviteMemberDeps,
  InviteMemberInput,
  InviteMemberOutput,
} from './application/invite-member.js';
export { acceptInvitation } from './application/accept-invitation.js';
export type {
  AcceptInvitationDeps,
  AcceptInvitationInput,
  AcceptInvitationOutput,
} from './application/accept-invitation.js';
export { revokeInvitation } from './application/revoke-invitation.js';
export { listInvitations } from './application/list-invitations.js';
export { listMembers } from './application/list-members.js';
export { changeMemberRole } from './application/change-role.js';
export { removeMember } from './application/remove-member.js';

// application — پورت‌ها
export type {
  MembershipRepository,
  InvitationRepository,
  UserDirectory,
  InvitationSmsSender,
  IdGenerator,
  Clock,
} from './application/ports.js';
export { systemClock, uuidGenerator } from './application/ports.js';

// infrastructure — پیاده‌سازی‌های in-memory برای تست
export {
  InMemoryMembershipRepository,
  InMemoryInvitationRepository,
  InMemoryUserDirectory,
  createSequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';

// presentation — routeها
export {
  registerMembershipRoutes,
} from './presentation/membership.routes.js';
export type { MembershipRoutesDeps } from './presentation/membership.routes.js';
