/** Documents use cases. */
import { createDocumentTemplate, createTemplateVersion } from '../domain/template.js';
import { createStoredFile, sha256Hex } from '../domain/file.js';
import { DocumentNotFoundError, DuplicateDocumentCodeError, IdempotencyConflictError, InvalidTemplateError } from '../domain/errors.js';
import type { Clock, FileRepository, FileStorage, IdGenerator, TemplateRepository, VersionRepository } from './ports.js';

export interface DocumentsDeps {
  templates: TemplateRepository;
  versions: VersionRepository;
  files: FileRepository;
  storage: FileStorage;
  clock: Clock;
  idGenerator: IdGenerator;
}

export async function createTemplateUseCase(deps: DocumentsDeps, input: {
  organizationId: string; code: string; name: string;
}) {
  const dup = await deps.templates.findByCode(input.organizationId, input.code);
  if (dup !== null) throw new DuplicateDocumentCodeError('DocumentTemplate', input.code);
  const template = createDocumentTemplate({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    code: input.code, name: input.name, now: deps.clock.now(),
  });
  return deps.templates.create(template);
}

export async function addTemplateVersionUseCase(deps: DocumentsDeps, input: {
  organizationId: string; templateId: string; schema: string;
  effectiveFrom: Date; effectiveTo?: Date | null;
}) {
  const template = await deps.templates.findById(input.organizationId, input.templateId);
  if (template === null) throw new DocumentNotFoundError('DocumentTemplate', input.templateId);
  const existing = await deps.versions.listByTemplate(input.organizationId, input.templateId);
  const version = createTemplateVersion({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    templateId: input.templateId, version: existing.length + 1,
    schema: input.schema, effectiveFrom: input.effectiveFrom,
    effectiveTo: input.effectiveTo ?? null, now: deps.clock.now(),
  });
  return deps.versions.create(version);
}

export async function uploadFileUseCase(deps: DocumentsDeps, input: {
  organizationId: string; ownerType: string; ownerId: string;
  fileName: string; mimeType: string; content: Uint8Array;
  templateId?: string | null; idempotencyKey?: string | null;
  uploadedBy?: string | null; isPrivate?: boolean;
}) {
  if (input.idempotencyKey !== null && input.idempotencyKey !== undefined) {
    const prior = await deps.files.findByIdempotencyKey(input.organizationId, input.idempotencyKey);
    if (prior !== null) {
      const checksum = sha256Hex(input.content);
      if (prior.checksum === checksum && prior.fileName === input.fileName && prior.mimeType === input.mimeType) {
        return { file: prior, deduplicated: true };
      }
      throw new IdempotencyConflictError(input.idempotencyKey);
    }
  }
  let templateVersion: number | null = null;
  if (input.templateId !== null && input.templateId !== undefined) {
    const active = await deps.versions.activeAt(input.organizationId, input.templateId, deps.clock.now());
    if (active === null) throw new InvalidTemplateError('نسخه فعالی برای قالب یافت نشد.');
    templateVersion = active.version;
  }
  const draft = createStoredFile({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    ownerType: input.ownerType, ownerId: input.ownerId,
    fileName: input.fileName, mimeType: input.mimeType,
    sizeBytes: input.content.byteLength, checksum: '',
    templateId: input.templateId ?? null, templateVersion,
    idempotencyKey: input.idempotencyKey ?? null,
    uploadedBy: input.uploadedBy ?? null, isPrivate: input.isPrivate ?? true,
    uploadedAt: deps.clock.now(),
  });
  const put = await deps.storage.put(draft.storageKey, input.content, input.mimeType);
  const existing = await deps.files.findByChecksum(input.organizationId, put.checksum);
  if (existing !== null) {
    return { file: existing, deduplicated: true };
  }
  const saved = await deps.files.create({ ...draft, checksum: put.checksum, sizeBytes: put.sizeBytes });
  return { file: saved, deduplicated: false };
}

export async function getFileUrlUseCase(deps: DocumentsDeps, input: {
  organizationId: string; fileId: string; expiresInSeconds?: number | undefined;
}) {
  const file = await deps.files.findById(input.organizationId, input.fileId);
  if (file === null) throw new DocumentNotFoundError('StoredFile', input.fileId);
  const expires = input.expiresInSeconds ?? 3600;
  if (!Number.isInteger(expires) || expires < 60 || expires > 86400) {
    throw new InvalidTemplateError('انقضای URL باید بین ۶۰ تا ۸۶۴۰۰ ثانیه باشد.');
  }
  const url = await deps.storage.signedUrl(file.storageKey, expires);
  return { file, url, expiresInSeconds: expires };
}

export async function listFilesUseCase(deps: DocumentsDeps, input: {
  organizationId: string; ownerType: string; ownerId: string;
}) {
  return deps.files.listByOwner(input.organizationId, input.ownerType, input.ownerId);
}
