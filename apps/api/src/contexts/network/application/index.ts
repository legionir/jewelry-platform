/**
 * Network context — barrel لایه application.
 */

export { requestRelationship } from './request-relationship.js';
export type {
  RequestRelationshipDeps,
  RequestRelationshipInput,
  RequestRelationshipOutput,
} from './request-relationship.js';
export { acceptRelationshipUseCase } from './accept-relationship.js';
export type {
  AcceptRelationshipDeps,
  AcceptRelationshipInput,
  AcceptRelationshipOutput,
} from './accept-relationship.js';
export { rejectRelationshipUseCase } from './reject-relationship.js';
export type {
  RejectRelationshipDeps,
  RejectRelationshipInput,
  RejectRelationshipOutput,
} from './reject-relationship.js';
export { revokeRelationshipUseCase } from './revoke-relationship.js';
export type {
  RevokeRelationshipDeps,
  RevokeRelationshipInput,
  RevokeRelationshipOutput,
} from './revoke-relationship.js';
export { listRelationships } from './list-relationships.js';
export type {
  ListRelationshipsDeps,
  ListRelationshipsInput,
  ListRelationshipsOutput,
} from './list-relationships.js';
export { grantConsentUseCase } from './grant-consent.js';
export type {
  GrantConsentDeps,
  GrantConsentInput,
  GrantConsentOutput,
} from './grant-consent.js';
export { revokeConsentUseCase } from './revoke-consent.js';
export type {
  RevokeConsentDeps,
  RevokeConsentInput,
  RevokeConsentOutput,
} from './revoke-consent.js';
export { listConsents } from './list-consents.js';
export type {
  ListConsentsDeps,
  ListConsentsInput,
  ListConsentsOutput,
} from './list-consents.js';
export { checkAccess } from './check-access.js';
export type {
  CheckAccessDeps,
  CheckAccessInput,
  CheckAccessOutput,
} from './check-access.js';
export type {
  RelationshipRepository,
  ConsentRepository,
  IdGenerator,
  Clock,
} from './ports.js';
export { systemClock, uuidGenerator } from './ports.js';