/**
 * Parties context — use case «آپلود سند» با ذخیره‌سازی و metadata.
 *
 * قواعد امنیتی در domain/document.ts اعمال می‌شود (whitelist MIME، حد حجم،
 * sanitize نام فایل). checksum توسط storage محاسبه می‌شود (sha256).
 */

import { createDocument } from '../domain/document.js';
import type { Document } from '../domain/document.js';
import type {
  DocumentRepository,
  DocumentStorage,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case آپلود سند. */
export interface UploadDocumentDeps {
  documentRepository: DocumentRepository;
  storage: DocumentStorage;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface UploadDocumentInput {
  organizationId: string;
  ownerType: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  content: Uint8Array;
  uploadedBy?: string | null;
  isPrivate?: boolean;
}

/** خروجی use case. */
export interface UploadDocumentOutput {
  document: Document;
  deduplicated: boolean;
}

/** آپلود سند: ذخیره محتوا در storage و ثبت metadata. */
export async function uploadDocument(
  deps: UploadDocumentDeps,
  input: UploadDocumentInput,
): Promise<UploadDocumentOutput> {
  const id = deps.idGenerator.generate();
  const uploadedAt = deps.clock.now();
  // createDocument اعتبارسنجی MIME/حجم/نام فایل را انجام می‌دهد و storageKey می‌سازد.
  const document = createDocument({
    id,
    organizationId: input.organizationId,
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.content.byteLength,
    checksum: '',
    uploadedBy: input.uploadedBy ?? null,
    isPrivate: input.isPrivate ?? true,
    uploadedAt,
  });

  const put = await deps.storage.put(document.storageKey, input.content, input.mimeType);

  // dedup: اگر سندی با همان checksum در همین سازمان وجود دارد، metadata جدید ثبت نمی‌شود.
  const existing = await deps.documentRepository.findByChecksum(
    input.organizationId,
    put.checksum,
  );
  if (existing !== null) {
    return { document: existing, deduplicated: true };
  }

  const saved = await deps.documentRepository.create({
    ...document,
    checksum: put.checksum,
    sizeBytes: put.sizeBytes,
  });
  return { document: saved, deduplicated: false };
}
