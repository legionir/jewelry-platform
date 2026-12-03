/**
 * Network context — use case «درخواست رابطه تجاری».
 */

import { assertNotAlreadyRelated, createRelationship } from '../domain/relationship.js';
import type { RelationshipType } from '../domain/relationship.js';
import type { Clock, IdGenerator, RelationshipRepository } from './ports.js';

/** وابستگی‌های use case درخواست رابطه. */
export interface RequestRelationshipDeps {
  relationshipRepository: RelationshipRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface RequestRelationshipInput {
  fromOrganizationId: string;
  toOrganizationId: string;
  type: RelationshipType;
  requestedBy?: string | null;
}

/** خروجی use case. */
export interface RequestRelationshipOutput {
  id: string;
  fromOrganizationId: string;
  toOrganizationId: string;
  type: RelationshipType;
  status: string;
  requestedAt: Date;
}

/** اجرای use case درخواست رابطه (from ≠ to، بدون رابطه تکراری). */
export async function requestRelationship(
  deps: RequestRelationshipDeps,
  input: RequestRelationshipInput,
): Promise<RequestRelationshipOutput> {
  await assertNotAlreadyRelated(
    await deps.relationshipRepository.listForOrganization(input.fromOrganizationId),
    input.fromOrganizationId,
    input.toOrganizationId,
  );
  const now = deps.clock.now();
  const relationship = createRelationship({
    id: deps.idGenerator.generate(),
    fromOrganizationId: input.fromOrganizationId,
    toOrganizationId: input.toOrganizationId,
    type: input.type,
    ...(input.requestedBy !== undefined && input.requestedBy !== null
      ? { requestedBy: input.requestedBy }
      : {}),
    requestedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  const saved = await deps.relationshipRepository.create(relationship);
  return {
    id: saved.id,
    fromOrganizationId: saved.fromOrganizationId,
    toOrganizationId: saved.toOrganizationId,
    type: saved.type,
    status: saved.status,
    requestedAt: saved.requestedAt,
  };
}