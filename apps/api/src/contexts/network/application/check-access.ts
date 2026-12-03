/**
 * Network context — use case «بررسی دسترسی به داده اشتراک‌گذاری‌شده».
 *
 * پیش از هر اشتراک داده، این use case صدا زده می‌شود:
 *   1) رابطه باید فعال باشد (و سازمان مصرف‌کننده در آن شرکت داشته باشد).
 *   2) consent فعال برای scope درخواستی وجود داشته باشد.
 *
 * «فوری بودن لغو» اینجا هم تضمین می‌شود: چون hasActiveConsent وضعیت فعلی
 * entity را می‌خواند، لغو consent در همان لحظه دسترسی را قطع می‌کند.
 */

import { canAccessSharedData } from '../domain/consent.js';
import type { ConsentScope } from '../domain/consent.js';
import { RelationshipNotFoundError } from '../domain/errors.js';
import { isRelationshipActive, isRelationshipVisibleTo } from '../domain/relationship.js';
import type { Clock, ConsentRepository, RelationshipRepository } from './ports.js';

/** وابستگی‌های use case بررسی دسترسی. */
export interface CheckAccessDeps {
  relationshipRepository: RelationshipRepository;
  consentRepository: ConsentRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface CheckAccessInput {
  relationshipId: string;
  consumerOrganizationId: string;
  scope: ConsentScope;
}

/** خروجی use case. */
export interface CheckAccessOutput {
  allowed: boolean;
  relationshipId: string;
  scope: ConsentScope;
}

/** اجرای use case بررسی دسترسی پیش از اشتراک داده. */
export async function checkAccess(
  deps: CheckAccessDeps,
  input: CheckAccessInput,
): Promise<CheckAccessOutput> {
  const relationship = await deps.relationshipRepository.findById(input.relationshipId);
  if (
    relationship === null ||
    !isRelationshipVisibleTo(relationship, input.consumerOrganizationId)
  ) {
    throw new RelationshipNotFoundError(input.relationshipId);
  }
  if (!isRelationshipActive(relationship)) {
    return { allowed: false, relationshipId: input.relationshipId, scope: input.scope };
  }

  const consents = await deps.consentRepository.listByRelationship(input.relationshipId);
  const allowed = canAccessSharedData(
    consents,
    input.relationshipId,
    input.consumerOrganizationId,
    input.scope,
    deps.clock.now(),
  );
  return { allowed, relationshipId: input.relationshipId, scope: input.scope };
}
