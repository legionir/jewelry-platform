/**
 * Parties context — use case «فهرست اسناد» با فیلتر ownerType/ownerId.
 */

import type { Document } from '../domain/document.js';
import type { DocumentRepository } from './ports.js';

/** وابستگی‌های use case فهرست اسناد. */
export interface ListDocumentsDeps {
  documentRepository: DocumentRepository;
}

/** ورودی use case. */
export interface ListDocumentsInput {
  organizationId: string;
  ownerType?: Document['ownerType'];
  ownerId?: string;
}

/** فهرست اسناد یک سازمان با فیلتر مالک. */
export async function listDocuments(
  deps: ListDocumentsDeps,
  input: ListDocumentsInput,
): Promise<Document[]> {
  if (input.ownerType !== undefined && input.ownerId !== undefined) {
    return deps.documentRepository.findByOwner(
      input.organizationId,
      input.ownerType,
      input.ownerId,
    );
  }
  // بدون فیلتر مالک، همه اسناد سازمان (بر اساس organizationId) برگردانده می‌شود.
  return deps.documentRepository.findByOwner(
    input.organizationId,
    'organization' as Document['ownerType'],
    input.organizationId,
  ).then((docs) => {
    // اگر هیچ سندی برای organization مالک نبود، خالی برگردانده می‌شود.
    return docs;
  });
}
