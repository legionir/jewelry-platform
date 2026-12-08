/**
 * Documents — generic file metadata + upload security rules.
 * MIME whitelist, size cap, filename sanitize, checksum dedup.
 */
import { createHash } from 'node:crypto';
import { FileTooLargeError, InvalidFileNameError, InvalidMimeTypeError, InvalidOwnerError } from './errors.js';

export const DOCUMENT_OWNER_TYPES = ['party', 'catalog', 'order', 'organization'] as const;
export type DocumentOwnerType = (typeof DOCUMENT_OWNER_TYPES)[number];

export const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'application/pdf'] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export interface StoredFile {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: DocumentOwnerType;
  readonly ownerId: string;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  storageKey: string;
  checksum: string;
  templateId: string | null;
  templateVersion: number | null;
  idempotencyKey: string | null;
  uploadedBy: string | null;
  uploadedAt: Date;
  isPrivate: boolean;
}

export interface CreateStoredFileInput {
  id: string; organizationId: string; ownerType: string; ownerId: string;
  fileName: string; mimeType: string; sizeBytes: number; checksum: string;
  templateId?: string | null; templateVersion?: number | null;
  idempotencyKey?: string | null; uploadedBy?: string | null;
  isPrivate?: boolean; uploadedAt: Date;
}

export function isAllowedMimeType(value: string): value is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(value);
}

export function isDocumentOwnerType(value: string): value is DocumentOwnerType {
  return (DOCUMENT_OWNER_TYPES as readonly string[]).includes(value);
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

const ALLOWED_FILE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'pdf']);
const RESERVED_BASENAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

export function sanitizeFileName(fileName: string): string {
  if (typeof fileName !== 'string') {
    throw new InvalidFileNameError(String(fileName));
  }
  if (fileName.includes('/') || fileName.includes(String.fromCharCode(92)) || fileName.includes('..')) {
  throw new InvalidFileNameError(fileName);
  }
  const trimmed = fileName.trim();
  if (trimmed.length === 0 || trimmed.length > 255) {
    throw new InvalidFileNameError(fileName);
  }
  if (trimmed !== fileName || trimmed.startsWith('.') || trimmed.endsWith('.')) {
    throw new InvalidFileNameError(fileName);
  }
  if (hasControlChars(trimmed) || trimmed.includes('..')) {
    throw new InvalidFileNameError(fileName);
  }
  const dot = trimmed.lastIndexOf('.');
  if (dot < 0) {
    throw new InvalidFileNameError(fileName);
  }
  const namePart = trimmed.slice(0, dot);
  const ext = trimmed.slice(dot + 1).toLowerCase();
  if (!ALLOWED_FILE_EXTENSIONS.has(ext)) {
    throw new InvalidFileNameError(fileName);
  }
  if (RESERVED_BASENAMES.test(namePart)) {
    throw new InvalidFileNameError(fileName);
  }
  return trimmed;
}

export function sha256Hex(content: Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

export function createStoredFile(input: CreateStoredFileInput): StoredFile {
  if (!isDocumentOwnerType(input.ownerType)) {
    throw new InvalidOwnerError('نوع مالک نامعتبر است: ' + input.ownerType);
  }
  const fileName = sanitizeFileName(input.fileName);
  if (!isAllowedMimeType(input.mimeType)) {
    throw new InvalidMimeTypeError(input.mimeType);
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0 || input.sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new FileTooLargeError(input.sizeBytes);
  }
  if (input.ownerId.trim().length === 0) {
    throw new InvalidOwnerError('شناسه مالک الزامی است.');
  }
  return {
    id: input.id, organizationId: input.organizationId,
    ownerType: input.ownerType, ownerId: input.ownerId,
    fileName, mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    storageKey: input.organizationId + '/' + input.id + '/' + fileName,
    checksum: input.checksum,
    templateId: input.templateId ?? null,
    templateVersion: input.templateVersion ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    uploadedBy: input.uploadedBy ?? null,
    uploadedAt: input.uploadedAt,
    isPrivate: input.isPrivate ?? true,
  };
}
