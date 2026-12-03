/**
 * Network context — use case «پذیرش رابطه تجاری».
 */

import { acceptRelationship } from '../domain/relationship.js';
import { RelationshipNotFoundError } from '../domain/errors.js';
import type { Clock, RelationshipRepository } from './ports.js';

/** وابستگی‌های use case پذیرش رابطه. */
export interface AcceptRelationshipDeps {
  relationshipRepository: RelationshipRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface AcceptRelationshipInput {
  relationshipId: string;
  /** سازمانی که دعوت را می‌پذیرد (طرف مقصد). */
  organizationId: string;
}

/** خروجی use case. */
export interface AcceptRelationshipOutput {
  id: string;
  fromOrganizationId: string;
  toOrganizationId: string;
  type: string;
  status: string;
  respondedAt: Date | null;
}

/** اجرای use case پذیرش رابطه (pending → active). */
export async function acceptRelationshipUseCase(
  deps: AcceptRelationshipDeps,
  input: AcceptRelationshipInput,
): Promise<AcceptRelationshipOutput> {
  const existing = await deps.relationshipRepository.findVisibleById(
    input.relationshipId,
    input.organizationId,
  );
  if (existing === null) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  // فقط طرف دعوت‌شده (to) می‌تواند بپذیرد.
  if (existing.toOrganizationId !== input.organizationId) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  const updated = await deps.relationshipRepository.update(
    acceptRelationship(existing, deps.clock.now()),
  );
  return {
    id: updated.id,
    fromOrganizationId: updated.fromOrganizationId,
    toOrganizationId: updated.toOrganizationId,
    type: updated.type,
    status: updated.status,
    respondedAt: updated.respondedAt,
  };
}