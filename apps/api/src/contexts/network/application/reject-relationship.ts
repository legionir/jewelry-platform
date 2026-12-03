/**
 * Network context — use case «رد رابطه تجاری».
 */

import { rejectRelationship } from '../domain/relationship.js';
import { RelationshipNotFoundError } from '../domain/errors.js';
import type { Clock, RelationshipRepository } from './ports.js';

/** وابستگی‌های use case رد رابطه. */
export interface RejectRelationshipDeps {
  relationshipRepository: RelationshipRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface RejectRelationshipInput {
  relationshipId: string;
  /** سازمانی که دعوت را رد می‌کند (طرف مقصد). */
  organizationId: string;
}

/** خروجی use case. */
export interface RejectRelationshipOutput {
  id: string;
  fromOrganizationId: string;
  toOrganizationId: string;
  type: string;
  status: string;
  respondedAt: Date | null;
}

/** اجرای use case رد رابطه (pending → rejected). */
export async function rejectRelationshipUseCase(
  deps: RejectRelationshipDeps,
  input: RejectRelationshipInput,
): Promise<RejectRelationshipOutput> {
  const existing = await deps.relationshipRepository.findVisibleById(
    input.relationshipId,
    input.organizationId,
  );
  if (existing === null) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  if (existing.toOrganizationId !== input.organizationId) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  const updated = await deps.relationshipRepository.update(
    rejectRelationship(existing, deps.clock.now()),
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