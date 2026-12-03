/**
 * Parties context — use case «حذف سند».
 *
 * سند خصوصی فقط برای سازمان مالک قابل حذف است.
 */

import {
  DocumentNotFoundError,
  DocumentAccessDeniedError,
} from '../domain/errors.js';
import type { DocumentRepository, DocumentStorage } from './ports.js';

/** وابستگی‌های use case حذف سند. */
export interface DeleteDocumentDeps {
  documentRepository: DocumentRepository;
  storage: DocumentStorage;
}

/** حذف سند از storage و metadata. */
export async function deleteDocument(
  deps: DeleteDocumentDeps,
  input: { documentId: string; organizationId: string },
): Promise<void> {
  const document = await deps.documentRepository.findById(input.documentId);
  if (document === null) {
    throw new DocumentNotFoundError(input.documentId);
  }
  if (document.isPrivate && document.organizationId !== input.organizationId) {
    throw new DocumentAccessDeniedError(input.documentId);
  }
  await deps.storage.delete(document.storageKey);
  await deps.documentRepository.delete(input.documentId);
}
