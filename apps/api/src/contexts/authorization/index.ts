/**
 * Public API of the authorization context.
 *
 * Other contexts may only import from this file, never from
 * authorization/domain, authorization/application,
 * authorization/infrastructure or authorization/presentation directly.
 */
export const AUTHORIZATION_CONTEXT = 'authorization';
export {
  AuthorizationRole,
  AUTHORIZATION_ROLES,
  AuthorizationPermission,
  ALL_PERMISSIONS,
  PERMISSIONS_MATRIX,
  SENSITIVE_ACTIONS,
} from './domain/permissions.js';
export type { AuthorizationRole as AuthorizationRoleType } from './domain/permissions.js';
export type { AuthorizationPermission as AuthorizationPermissionType } from './domain/permissions.js';
export type { SensitiveAction } from './domain/permissions.js';
export {
  hasAuthorization,
  assertAuthorization,
  permissionsOf,
  isSensitiveAction,
  requiredPermissionFor,
} from './domain/permissions.js';
export { ApprovalStatus, ApprovalDecision } from './domain/approval.js';
export type { SensitiveApproval } from './domain/approval.js';
export { createApproval, decideApproval, expireApproval, isApprovalExpired } from './domain/approval.js';
export {
  AuthorizationError,
  AuthorizationForbiddenError,
  ApprovalNotFoundError,
  ApprovalStateError,
  SelfApprovalError,
  InvalidApprovalError,
} from './domain/errors.js';
export {
  checkPermissionUseCase,
  getMatrixUseCase,
  requestApprovalUseCase,
  decideApprovalUseCase,
  listApprovalsUseCase,
} from './application/authorization.js';
export type {
  CheckPermissionInput,
  RequestApprovalInput,
  DecideApprovalInput,
} from './application/authorization.js';
export type { ApprovalRepository, Clock, IdGenerator } from './application/ports.js';
export { systemClock, uuidGenerator } from './application/ports.js';
export { InMemoryApprovalRepository } from './infrastructure/in-memory.repositories.js';
export { registerAuthorizationRoutes } from './presentation/authorization.routes.js';
export type { AuthorizationRoutesDeps } from './presentation/authorization.routes.js';
export {
  GUILD_SECTIONS,
  GUILD_SECTION_IDS,
  PLAN_FEATURE_KEYS,
  sectionById,
  isKnownPermission,
  isKnownPlanFeature,
} from './domain/section-roles.js';
export type { GuildSectionAccess, GuildSectionId, PlanFeatureKey, SectionAuthModel } from './domain/section-roles.js';
