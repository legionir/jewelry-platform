/** Documents in-memory repos (tenant-scoped). */
import type { DocumentTemplate, TemplateVersion } from '../domain/template.js';
import type { StoredFile } from '../domain/file.js';
import type { FileRepository, TemplateRepository, VersionRepository } from '../application/ports.js';

export class InMemoryDocumentTemplateRepository implements TemplateRepository {
  private readonly items = new Map<string, DocumentTemplate>();
  async create(t: DocumentTemplate): Promise<DocumentTemplate> { this.items.set(t.id, t); return t; }
  async findById(org: string, id: string): Promise<DocumentTemplate | null> {
    const f = this.items.get(id);
    return f !== undefined && f.organizationId === org ? f : null;
  }
  async findByCode(org: string, code: string): Promise<DocumentTemplate | null> {
    for (const t of this.items.values()) {
      if (t.organizationId === org && t.code === code) return t;
    }
    return null;
  }
  async list(org: string): Promise<DocumentTemplate[]> {
    return [...this.items.values()].filter((t) => t.organizationId === org);
  }
}

export class InMemoryTemplateVersionRepository implements VersionRepository {
  private readonly items = new Map<string, TemplateVersion>();
  async create(v: TemplateVersion): Promise<TemplateVersion> { this.items.set(v.id, v); return v; }
  async listByTemplate(org: string, templateId: string): Promise<TemplateVersion[]> {
    return [...this.items.values()].filter((v) => v.organizationId === org && v.templateId === templateId);
  }
  async activeAt(org: string, templateId: string, at: Date): Promise<TemplateVersion | null> {
    const cands = [...this.items.values()].filter((v) =>
      v.organizationId === org && v.templateId === templateId &&
      v.effectiveFrom <= at && (v.effectiveTo === null || at < v.effectiveTo));
    cands.sort((a, b) => b.version - a.version);
    return cands[0] ?? null;
  }
}

export class InMemoryStoredFileRepository implements FileRepository {
  private readonly items = new Map<string, StoredFile>();
  async create(f: StoredFile): Promise<StoredFile> { this.items.set(f.id, f); return f; }
  async findById(org: string, id: string): Promise<StoredFile | null> {
    const f = this.items.get(id);
    return f !== undefined && f.organizationId === org ? f : null;
  }
  async findByChecksum(org: string, checksum: string): Promise<StoredFile | null> {
    for (const f of this.items.values()) {
      if (f.organizationId === org && f.checksum === checksum) return f;
    }
    return null;
  }
  async findByIdempotencyKey(org: string, key: string): Promise<StoredFile | null> {
    for (const f of this.items.values()) {
      if (f.organizationId === org && f.idempotencyKey === key) return f;
    }
    return null;
  }
  async listByOwner(org: string, ownerType: string, ownerId: string): Promise<StoredFile[]> {
    return [...this.items.values()].filter((f) =>
      f.organizationId === org && f.ownerType === ownerType && f.ownerId === ownerId);
  }
  async findPublicById(id: string): Promise<StoredFile | null> {
    const f = this.items.get(id);
    return f !== undefined && f.isPrivate === false ? f : null;
  }
  async listPublicByOwner(ownerType: string, ownerId: string): Promise<StoredFile[]> {
    return [...this.items.values()].filter((f) =>
      f.ownerType === ownerType && f.ownerId === ownerId && f.isPrivate === false);
  }
}
