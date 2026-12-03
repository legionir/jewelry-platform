/**
 * Network context — use case «فهرست روابط سازمان جاری».
 *
 * tenant isolation: فهرست همیشه به سازمان جاری محدود می‌شود؛ سازمان ثالث
 * هرگز رکورد رابطه را نمی‌بیند.
 */

import type { BusinessRelationship } from '../domain/relationship.js';
import type { RelationshipRepository } from './ports.js';

/** وابستگی‌های use case فهرست روابط. */
export interface ListRelationshipsDeps {
  relationshipRepository: RelationshipRepository;
}

/** ورودی use case. */
export interface ListRelationshipsInput {
  organizationId: string;
  status?: BusinessRelationship['status'];
}

/** خروجی use case. */
export interface ListRelationshipsOutput {
  items: BusinessRelationship[];
}

/** اجرای use case فهرست روابط سازمان جاری. */
export async function listRelationships(
  deps: ListRelationshipsDeps,
  input: ListRelationshipsInput,
): Promise<ListRelationshipsOutput> {
  const items = await deps.relationshipRepository.listForOrganization(input.organizationId);
  const filtered =
    input.status === undefined ? items : items.filter((item) => item.status === input.status);
  return { items: filtered };
}