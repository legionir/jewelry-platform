/** Documents ports. */
import type { DocumentTemplate, TemplateVersion } from '../domain/template.js';
import type { StoredFile } from '../domain/file.js';

export interface IdGenerator { generate(): string; }
export interface Clock { now(): Date; }
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };

export interface TemplateRepository {
  create(t: DocumentTemplate): Promise<DocumentTemplate>;
  findById(org: string, id: string): Promise<DocumentTemplate | null>;
  findByCode(org: string, code: string): Promise<DocumentTemplate | null>;
  list(org: string): Promise<DocumentTemplate[]>;
}

export interface VersionRepository {
  create(v: TemplateVersion): Promise<TemplateVersion>;
  listByTemplate(org: string, templateId: string): Promise<TemplateVersion[]>;
  activeAt(org: string, templateId: string, at: Date): Promise<TemplateVersion | null>;
}

export interface FileRepository {
  create(f: StoredFile): Promise<StoredFile>;
  findById(org: string, id: string): Promise<StoredFile | null>;
  findByChecksum(org: string, checksum: string): Promise<StoredFile | null>;
  findByIdempotencyKey(org: string, key: string): Promise<StoredFile | null>;
  listByOwner(org: string, ownerType: string, ownerId: string): Promise<StoredFile[]>;
  /** یافتن فایل عمومی (isPrivate=false) بدون محدودیت سازمان — برای ویترین عمومی. */
  findPublicById(id: string): Promise<StoredFile | null>;
  /** فهرست فایل‌های عمومی یک مالک در همه سازمان‌ها — برای ویترین عمومی. */
  listPublicByOwner(ownerType: string, ownerId: string): Promise<StoredFile[]>;
}

export interface PutResult { storageKey: string; checksum: string; sizeBytes: number; }

export interface FileStorage {
  put(key: string, content: Uint8Array, mimeType: string): Promise<PutResult>;
  get(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
  signedUrl(key: string, expiresInSeconds: number): Promise<string>;
  verifySignature?(url: string): Promise<boolean>;
}
