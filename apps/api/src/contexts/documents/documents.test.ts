/** Documents unit tests. */
import { describe, expect, it } from 'vitest';
import { createStoredFile, sanitizeFileName } from './domain/file.js';
import { addTemplateVersionUseCase, createTemplateUseCase, getFileUrlUseCase, uploadFileUseCase } from './application/documents.js';
import { InMemoryDocumentTemplateRepository, InMemoryStoredFileRepository, InMemoryTemplateVersionRepository } from './infrastructure/in-memory.repositories.js';
import { LocalFileService } from './infrastructure/file-service.js';

function deps() {
  let n = 0;
  return {
    templates: new InMemoryDocumentTemplateRepository(),
    versions: new InMemoryTemplateVersionRepository(),
    files: new InMemoryStoredFileRepository(),
    storage: new LocalFileService('test-secret'),
    clock: { now: () => new Date('2026-02-01T00:00:00.000Z') },
    idGenerator: { generate: () => 'd-' + (++n) },
  };
}

function bytes(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

describe('documents', () => {
  it('creates template + versioned schemas + resolves active version', async () => {
    const d = deps();
    const t = await createTemplateUseCase(d, { organizationId: 'o1', code: 'INV', name: 'فاکتور' });
    const v1 = await addTemplateVersionUseCase(d, {
      organizationId: 'o1', templateId: t.id, schema: '{"title":"v1"}',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(v1.version).toBe(1);
    const v2 = await addTemplateVersionUseCase(d, {
      organizationId: 'o1', templateId: t.id, schema: '{"title":"v2"}',
      effectiveFrom: new Date('2026-02-01T00:00:00.000Z'),
    });
    expect(v2.version).toBe(2);
    const old = await d.versions.activeAt('o1', t.id, new Date('2026-01-15T00:00:00.000Z'));
    expect(old?.version).toBe(1);
    const now = await d.versions.activeAt('o1', t.id, new Date('2026-03-01T00:00:00.000Z'));
    expect(now?.version).toBe(2);
  });

  it('rejects invalid schema and bad effective window', async () => {
    const d = deps();
    const t = await createTemplateUseCase(d, { organizationId: 'o1', code: 'A', name: 'a' });
    await expect(addTemplateVersionUseCase(d, {
      organizationId: 'o1', templateId: t.id, schema: 'not-json',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    })).rejects.toThrow();
    await expect(addTemplateVersionUseCase(d, {
      organizationId: 'o1', templateId: t.id, schema: '{"a":1}',
      effectiveFrom: new Date('2026-02-01T00:00:00.000Z'),
      effectiveTo: new Date('2026-01-01T00:00:00.000Z'),
    })).rejects.toThrow();
  });

  it('rejects dangerous filenames, bad mime and wrong org access', async () => {
    expect(() => sanitizeFileName('passwd')).toThrow();
    expect(() => sanitizeFileName('../secret.pdf')).toThrow();
    expect(() => sanitizeFileName('NUL.pdf')).toThrow();
    expect(() => createStoredFile({
      id: 'x', organizationId: 'o1', ownerType: 'party', ownerId: 'p1',
      fileName: 'a.png', mimeType: 'image/gif', sizeBytes: 10, checksum: 'c',
      uploadedAt: new Date(),
    })).toThrow();
    const d = deps();
    const up = await uploadFileUseCase(d, {
      organizationId: 'o1', ownerType: 'party', ownerId: 'p1',
      fileName: 'doc.pdf', mimeType: 'application/pdf', content: bytes('hello'),
    });
    expect(up.deduplicated).toBe(false);
    expect(await d.files.findById('o2', up.file.id)).toBeNull();
  });

  it('dedups identical content and enforces idempotency conflicts', async () => {
    const d = deps();
    const first = await uploadFileUseCase(d, {
      organizationId: 'o1', ownerType: 'order', ownerId: 'ord-1',
      fileName: 'a.pdf', mimeType: 'application/pdf', content: bytes('same'),
      idempotencyKey: 'k-1',
    });
    const retry = await uploadFileUseCase(d, {
      organizationId: 'o1', ownerType: 'order', ownerId: 'ord-1',
      fileName: 'a.pdf', mimeType: 'application/pdf', content: bytes('same'),
      idempotencyKey: 'k-1',
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.file.id).toBe(first.file.id);
    await expect(uploadFileUseCase(d, {
      organizationId: 'o1', ownerType: 'order', ownerId: 'ord-1',
      fileName: 'b.pdf', mimeType: 'application/pdf', content: bytes('different'),
      idempotencyKey: 'k-1',
    })).rejects.toThrow();
  });

  it('signs urls and rejects expired signatures', async () => {
    const d = deps();
    const up = await uploadFileUseCase(d, {
      organizationId: 'o1', ownerType: 'catalog', ownerId: 'c1',
      fileName: 'img.png', mimeType: 'image/png', content: bytes('pixels'),
    });
    const got = await getFileUrlUseCase(d, { organizationId: 'o1', fileId: up.file.id, expiresInSeconds: 3600 });
    expect(got.url.includes('signature=')).toBe(true);
    expect(await d.storage.verifySignature?.(got.url)).toBe(true);
    const stale = got.url.replace(/expires=\d+/, 'expires=1');
    expect(await d.storage.verifySignature?.(stale)).toBe(false);
    await expect(getFileUrlUseCase(d, { organizationId: 'o2', fileId: up.file.id })).rejects.toThrow();
  });

  it('pins template version snapshot on upload', async () => {
    const d = deps();
    const t = await createTemplateUseCase(d, { organizationId: 'o1', code: 'T', name: 't' });
    await addTemplateVersionUseCase(d, {
      organizationId: 'o1', templateId: t.id, schema: '{"v":1}',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    });
    const up = await uploadFileUseCase(d, {
      organizationId: 'o1', ownerType: 'organization', ownerId: 'o1',
      fileName: 'f.pdf', mimeType: 'application/pdf', content: bytes('data'),
      templateId: t.id,
    });
    expect(up.file.templateId).toBe(t.id);
    expect(up.file.templateVersion).toBe(1);
  });
});
