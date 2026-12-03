/**
 * Network context — use case «صدور موافقت اشتراک داده».
 *
 * قاعده کلیدی: فقط مالک داده (ownerOrganizationId) می‌تواند consent بدهد.
 * رابطه باید فعال باشد و scope باید معتبر باشد.
 */

import { grantConsent } from '../domain/consent.js';
import type { ConsentScope } from '../domain/consent.js';
import { InvalidRelationshipError, NotDataOwnerError, RelationshipNotFoundError } from '../domain/errors.js';
import { isRelationshipActive } from '../domain/relationship.js';
import type { Clock, ConsentRepository, IdGenerator, RelationshipRepository } from './ports.js';

/** وابستگی‌های use case صدور موافقت. */
export interface GrantConsentDeps {
  relationshipRepository: RelationshipRepository;
  consentRepository: ConsentRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface GrantConsentInput {
  relationshipId: string;
  /** سازمان مالک داده؛ باید با owner در entity یکی باشد. */
  ownerOrganizationId: string;
  consumerOrganizationId: string;
  scope: ConsentScope;
  expiresAt?: Date | null;
}

/** خروجی use case. */
export interface GrantConsentOutput {
  id: string;
  relationshipId: string;
  ownerOrganizationId: string;
  consumerOrganizationId: string;
  scope: ConsentScope;
  grantedAt: Date;
  expiresAt: Date | null;
}

/** اجرای use case صدور موافقت (فقط مالک داده). */
export async function grantConsentUseCase(
  deps: GrantConsentDeps,
  input: GrantConsentInput,
): Promise<GrantConsentOutput> {
  const relationship = await deps.relationshipRepository.findById(input.relationshipId);
  if (relationship === null) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  const isParty =
    relationship.fromOrganizationId === input.ownerOrganizationId ||
    relationship.toOrganizationId === input.ownerOrganizationId;
  if (!isParty) {
    throw new NotDataOwnerError(input.ownerOrganizationId, relationship.fromOrganizationId);
  }
  if (!isRelationshipActive(relationship)) {
    throw new InvalidRelationshipError('موافقت فقط روی رابطه فعال قابل صدور است.');
  }
  const now = deps.clock.now();
  const consent = grantConsent({
    id: deps.idGenerator.generate(),
    relationshipId: input.relationshipId,
    ownerOrganizationId: input.ownerOrganizationId,
    consumerOrganizationId: input.consumerOrganizationId,
    scope: input.scope,
    grantedAt: now,
    ...(input.expiresAt !== undefined && input.expiresAt !== null
      ? { expiresAt: input.expiresAt }
      : {}),
  });
  const saved = await deps.consentRepository.create(consent);
  return {
    id: saved.id,
    relationshipId: saved.relationshipId,
    ownerOrganizationId: saved.ownerOrganizationId,
    consumerOrganizationId: saved.consumerOrganizationId,
    scope: saved.scope,
    grantedAt: saved.grantedAt,
    expiresAt: saved.expiresAt,
  };
}