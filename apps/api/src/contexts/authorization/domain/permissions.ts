/**
 * Authorization context - complete PERMISSIONS_MATRIX.
 *
 * This matrix is the single consolidated view of every API permission:
 * the 15 membership base permissions plus the permissions introduced by
 * the documents, reporting, consumer-discovery and platform-admin contexts.
 * Membership role literals are duplicated here on purpose so this domain
 * stays decoupled; authorization.test.ts asserts the matrix always covers
 * every membership base permission (no drift).
 */
import { AuthorizationForbiddenError } from './errors.js';

/** Roles known to the platform (mirrors memberships MembershipRole). */
export const AuthorizationRole = {
  Owner: 'owner',
  Admin: 'admin',
  Manager: 'manager',
  Accountant: 'accountant',
  Warehouse: 'warehouse',
  Viewer: 'viewer',
} as const;

export type AuthorizationRole = (typeof AuthorizationRole)[keyof typeof AuthorizationRole];

/** Every role, most privileged first. */
export const AUTHORIZATION_ROLES: readonly AuthorizationRole[] = [
  AuthorizationRole.Owner,
  AuthorizationRole.Admin,
  AuthorizationRole.Manager,
  AuthorizationRole.Accountant,
  AuthorizationRole.Warehouse,
  AuthorizationRole.Viewer,
];

/** Every permission known to the API. */
export const AuthorizationPermission = {
  OrgRead: 'org:read',
  OrgUpdate: 'org:update',
  MemberRead: 'member:read',
  MemberInvite: 'member:invite',
  MemberRoleChange: 'member:role_change',
  MemberRemove: 'member:remove',
  CatalogRead: 'catalog:read',
  CatalogWrite: 'catalog:write',
  OrderRead: 'order:read',
  OrderWrite: 'order:write',
  LedgerRead: 'ledger:read',
  LedgerWrite: 'ledger:write',
  WarehouseRead: 'warehouse:read',
  WarehouseWrite: 'warehouse:write',
  ReportRead: 'report:read',
  DocumentRead: 'document:read',
  DocumentWrite: 'document:write',
  ReportWrite: 'report:write',
  DiscoveryRead: 'discovery:read',
  DiscoveryWrite: 'discovery:write',
  DiscoveryModerate: 'discovery:moderate',
  PlatformTenantRead: 'platform:tenant_read',
  PlatformTenantWrite: 'platform:tenant_write',
  PlatformSupportRead: 'platform:support_read',
  PlatformSupportWrite: 'platform:support_write',
  PlatformProviderRead: 'platform:provider_read',
  PlatformProviderWrite: 'platform:provider_write',
  PlatformOutboxReplay: 'platform:outbox_replay',
  PlatformAuditRead: 'platform:audit_read',
  ApprovalRequest: 'auth:approval_request',
  ApprovalDecide: 'auth:approval_decide',
  MatrixRead: 'auth:matrix_read',
} as const;

export type AuthorizationPermission =
  (typeof AuthorizationPermission)[keyof typeof AuthorizationPermission];

/** Every known permission as a list (32 entries). */
export const ALL_PERMISSIONS: readonly AuthorizationPermission[] = [
  AuthorizationPermission.OrgRead,
  AuthorizationPermission.OrgUpdate,
  AuthorizationPermission.MemberRead,
  AuthorizationPermission.MemberInvite,
  AuthorizationPermission.MemberRoleChange,
  AuthorizationPermission.MemberRemove,
  AuthorizationPermission.CatalogRead,
  AuthorizationPermission.CatalogWrite,
  AuthorizationPermission.OrderRead,
  AuthorizationPermission.OrderWrite,
  AuthorizationPermission.LedgerRead,
  AuthorizationPermission.LedgerWrite,
  AuthorizationPermission.WarehouseRead,
  AuthorizationPermission.WarehouseWrite,
  AuthorizationPermission.ReportRead,
  AuthorizationPermission.DocumentRead,
  AuthorizationPermission.DocumentWrite,
  AuthorizationPermission.ReportWrite,
  AuthorizationPermission.DiscoveryRead,
  AuthorizationPermission.DiscoveryWrite,
  AuthorizationPermission.DiscoveryModerate,
  AuthorizationPermission.PlatformTenantRead,
  AuthorizationPermission.PlatformTenantWrite,
  AuthorizationPermission.PlatformSupportRead,
  AuthorizationPermission.PlatformSupportWrite,
  AuthorizationPermission.PlatformProviderRead,
  AuthorizationPermission.PlatformProviderWrite,
  AuthorizationPermission.PlatformOutboxReplay,
  AuthorizationPermission.PlatformAuditRead,
  AuthorizationPermission.ApprovalRequest,
  AuthorizationPermission.ApprovalDecide,
  AuthorizationPermission.MatrixRead,
];

/**
 * Complete role -> permissions matrix.
 * Owner and Admin hold every permission; platform write permissions are
 * reserved for those two roles and always require a second approver
 * (see SENSITIVE_ACTIONS) on top of the permission itself.
 */
export const PERMISSIONS_MATRIX: Record<AuthorizationRole, readonly AuthorizationPermission[]> = {
  [AuthorizationRole.Owner]: ALL_PERMISSIONS,
  [AuthorizationRole.Admin]: ALL_PERMISSIONS,
  [AuthorizationRole.Manager]: [
    AuthorizationPermission.OrgRead,
    AuthorizationPermission.MemberRead,
    AuthorizationPermission.MemberInvite,
    AuthorizationPermission.CatalogRead,
    AuthorizationPermission.CatalogWrite,
    AuthorizationPermission.OrderRead,
    AuthorizationPermission.OrderWrite,
    AuthorizationPermission.WarehouseRead,
    AuthorizationPermission.WarehouseWrite,
    AuthorizationPermission.ReportRead,
    AuthorizationPermission.DocumentRead,
    AuthorizationPermission.DocumentWrite,
    AuthorizationPermission.DiscoveryRead,
    AuthorizationPermission.DiscoveryWrite,
    AuthorizationPermission.ApprovalRequest,
    AuthorizationPermission.MatrixRead,
  ],
  [AuthorizationRole.Accountant]: [
    AuthorizationPermission.OrgRead,
    AuthorizationPermission.MemberRead,
    AuthorizationPermission.OrderRead,
    AuthorizationPermission.LedgerRead,
    AuthorizationPermission.LedgerWrite,
    AuthorizationPermission.ReportRead,
    AuthorizationPermission.ReportWrite,
    AuthorizationPermission.DocumentRead,
    AuthorizationPermission.DiscoveryRead,
    AuthorizationPermission.ApprovalRequest,
    AuthorizationPermission.MatrixRead,
  ],
  [AuthorizationRole.Warehouse]: [
    AuthorizationPermission.OrgRead,
    AuthorizationPermission.MemberRead,
    AuthorizationPermission.CatalogRead,
    AuthorizationPermission.OrderRead,
    AuthorizationPermission.WarehouseRead,
    AuthorizationPermission.WarehouseWrite,
    AuthorizationPermission.DocumentRead,
    AuthorizationPermission.DiscoveryRead,
    AuthorizationPermission.MatrixRead,
  ],
  [AuthorizationRole.Viewer]: [
    AuthorizationPermission.OrgRead,
    AuthorizationPermission.MemberRead,
    AuthorizationPermission.CatalogRead,
    AuthorizationPermission.OrderRead,
    AuthorizationPermission.LedgerRead,
    AuthorizationPermission.WarehouseRead,
    AuthorizationPermission.ReportRead,
    AuthorizationPermission.DocumentRead,
    AuthorizationPermission.DiscoveryRead,
    AuthorizationPermission.MatrixRead,
  ],
};

/** Sensitive actions that need a second-person approval to execute. */
export const SENSITIVE_ACTIONS = {
  'tenant:suspend': AuthorizationPermission.PlatformTenantWrite,
  'tenant:reactivate': AuthorizationPermission.PlatformTenantWrite,
  'provider:status': AuthorizationPermission.PlatformProviderWrite,
  'outbox:replay': AuthorizationPermission.PlatformOutboxReplay,
  'ledger:adjust': AuthorizationPermission.LedgerWrite,
} as const;

export type SensitiveAction = keyof typeof SENSITIVE_ACTIONS;

/** True for actions gated by the two-person approval flow. */
export function isSensitiveAction(action: string): action is SensitiveAction {
  return Object.prototype.hasOwnProperty.call(SENSITIVE_ACTIONS, action);
}

/** Permission the decider must hold for a sensitive action. */
export function requiredPermissionFor(action: SensitiveAction): AuthorizationPermission {
  return SENSITIVE_ACTIONS[action];
}

/** True when the role holds the permission. */
export function hasAuthorization(
  role: AuthorizationRole,
  permission: AuthorizationPermission,
): boolean {
  return PERMISSIONS_MATRIX[role].indexOf(permission) >= 0;
}

/**
 * Throw AuthorizationForbiddenError (403) unless the role holds permission.
 * Returns the role so calls can be chained after the check.
 */
export function assertAuthorization(
  role: AuthorizationRole,
  permission: AuthorizationPermission,
): AuthorizationRole {
  if (hasAuthorization(role, permission) === false) {
    throw new AuthorizationForbiddenError(role, permission);
  }
  return role;
}

/** Every permission of a role (for admin UI display). */
export function permissionsOf(role: AuthorizationRole): readonly AuthorizationPermission[] {
  return PERMISSIONS_MATRIX[role];
}
