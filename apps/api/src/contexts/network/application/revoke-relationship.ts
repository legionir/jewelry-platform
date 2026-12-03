/**
 * Network context — use case «لغو رابطه تجاری».
 *
 * لغو رابطه، دسترسی‌های مبتنی بر رابطه را هم قطع می‌کند چون use case
 * check-access هم وضعیت رابطه و هم consent فعال را بررسی می‌کند.
 */

import { revokeRelationship } from '../domain/relationship.js';
import { RelationshipNotFoundError } from '../domain/errors.js';
import type { Clock, RelationshipRepository } from './ports.js';

/** وابستگی‌های use case لغو رابطه. */
export interface RevokeRelationshipDeps {
  relationshipRepository: RelationshipRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface RevokeRelationshipInput {
  relationshipId: string;
  /** سازمان لغوکننده؛ باید یکی از دو طرف رابطه باشد. */
  organizationId: string;
}

/** خروجی use case. */
export interface RevokeRelationshipOutput {
  id: string;
  fromOrganizationId: string;
  toOrganizationId: string;
  type: string;
  status: string;
  revokedAt: Date | null;
}

/** اجرای use case لغو رابطه (active → revoked). */
export async function revokeRelationshipUseCase(
  deps: RevokeRelationshipDeps,
  input: RevokeRelationshipInput,
): Promise<RevokeRelationshipOutput> {
  const existing = await deps.relationshipRepository.findVisibleById(
    input.relationshipId,
    input.organizationId,
  );
  if (existing === null) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  const updated = await deps.relationshipRepository.update(
    revokeRelationship(existing, deps.clock.now()),
  );
  return {
    id: updated.id,
    fromOrganizationId: updated.fromOrganizationId,
    toOrganizationId: updated.toOrganizationId,
    type: updated.type,
    status: updated.status,
    revokedAt: updated.revokedAt,
  };
}