/**
 * Network context — public API (barrel).
 *
 * سایر contextها فقط می‌توانند از این فایل import کنند، نه از
 * network/domain، network/application، network/infrastructure یا
 * network/presentation.
 */

export const NETWORK_CONTEXT = 'network';

export type {
  BusinessRelationship,
  RelationshipType,
  RelationshipStatus,
  CreateRelationshipInput,
  DataShareConsent,
  ConsentScope,
  GrantConsentInput,
} from './domain/index.js';
export {
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
  CONSENT_SCOPES,
  createRelationship,
  acceptRelationship,
  rejectRelationship,
  revokeRelationship,
  isRelationshipActive,
  isRelationshipVisibleTo,
  counterpartOrganizationId,
  grantConsent,
  revokeConsent,
  hasActiveConsent,
  isConsentRevoked,
  isConsentExpired,
  canAccessSharedData,
  activeConsentsForScope,
  assertDataOwner,
} from './domain/index.js';
export type {
  RelationshipRepository,
  ConsentRepository,
  Clock,
  IdGenerator,
} from './application/ports.js';
export {
  systemClock,
  uuidGenerator,
} from './application/ports.js';
export {
  requestRelationship,
  acceptRelationshipUseCase,
  rejectRelationshipUseCase,
  revokeRelationshipUseCase,
  listRelationships,
  grantConsentUseCase,
  revokeConsentUseCase,
  listConsents,
  checkAccess,
} from './application/index.js';
export {
  InMemoryRelationshipRepository,
  InMemoryConsentRepository,
  KyselyRelationshipRepository,
  KyselyConsentRepository,
} from './infrastructure/index.js';
export {
  registerNetworkRoutes,
  type NetworkRoutesDeps,
} from './presentation/index.js';
export {
  NetworkError,
  RelationshipNotFoundError,
  InvalidRelationshipError,
  SelfRelationshipError,
  AlreadyRelatedError,
  ConsentNotFoundError,
  ConsentRevokedError,
  ConsentExpiredError,
  NotDataOwnerError,
} from './domain/errors.js';