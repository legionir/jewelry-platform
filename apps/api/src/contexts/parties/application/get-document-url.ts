/**
 * Parties context — use case «تولید URL امضاشده سند» با انقضا.
 *
 * سند خصوصی فقط برای سازمان مالک قابل دسترسی است.
 */

import {
  DocumentNotFoundError,
  DocumentAccessDeniedError,
} from '../domain/errors.js';
import type { DocumentRepository, DocumentStorage } from './ports.js';

/** وابستگی‌های use case تولید URL. */
export interface GetDocumentUrlDeps {
  documentRepository: DocumentRepository;
  storage: DocumentStorage;
}

/** ورودی use case. */
export interface GetDocumentUrlInput {
  documentId: string;
  /** سازمان درخواست‌کننده (از tenant context). */
  organizationId: string;
  expiresInSeconds?: number;
}

/** تولید URL امضاشده برای دانلود سند. */
export async function getDocumentUrl(
  deps: GetDocumentUrlDeps,
  input: GetDocumentUrlInput,
): Promise<{ url: string; expiresInSeconds: number }> {
  const document = await deps.documentRepository.findById(input.documentId);
  if (document === null) {
    throw new DocumentNotFoundError(input.documentId);
  }
  // سند خصوصی فقط برای سازمان مالک.
  if (document.isPrivate && document.organizationId !== input.organizationId) {
    throw new DocumentAccessDeniedError(input.documentId);
  }
  const expiresInSeconds = input.expiresInSeconds ?? 900; // ۱۵ دقیقه
  const url = await deps.storage.signedUrl(document.storageKey, expiresInSeconds);
  return { url, expiresInSeconds };
}
