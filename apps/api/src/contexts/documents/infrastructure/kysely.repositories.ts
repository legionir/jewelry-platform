/**
 * Documents context — پیاده‌سازی Kysely روی document_templates /
 * document_template_versions / stored_files. خواندن‌های عمومی (فایل‌های
 * is_private=false) با سیاست RLS «public read» migration 033 کار می‌کنند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { DocumentTemplate, TemplateVersion } from '../domain/template.js';
import type { AllowedMimeType, DocumentOwnerType, StoredFile } from '../domain/file.js';
import type { FileRepository, TemplateRepository, VersionRepository } from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const date = (v: unknown): Date => new Date(String(v));
const optDate = (v: unknown): Date | null => (v === null || v === undefined ? null : new Date(String(v)));
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

function toTemplate(r: Row): DocumentTemplate {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code), name: str(r.name),
    isActive: Boolean(r.is_active), createdAt: date(r.created_at),
  };
}

function toVersion(r: Row): TemplateVersion {
  return {
    id: str(r.id), organizationId: str(r.organization_id), templateId: str(r.template_id),
    version: Number(r.version), schema: str(r.schema), effectiveFrom: date(r.effective_from),
    effectiveTo: optDate(r.effective_to), createdAt: date(r.created_at),
  };
}

function toFile(r: Row): StoredFile {
  return {
    id: str(r.id), organizationId: str(r.organization_id),
    ownerType: str(r.owner_type) as DocumentOwnerType, ownerId: str(r.owner_id),
    fileName: str(r.file_name), mimeType: str(r.mime_type) as AllowedMimeType,
    sizeBytes: Number(r.size_bytes), storageKey: str(r.storage_key), checksum: str(r.checksum),
    templateId: optStr(r.template_id),
    templateVersion: r.template_version === null || r.template_version === undefined ? null : Number(r.template_version),
    idempotencyKey: optStr(r.idempotency_key), uploadedBy: optStr(r.uploaded_by),
    uploadedAt: date(r.uploaded_at), isPrivate: Boolean(r.is_private),
  };
}

export class KyselyTemplateRepository implements TemplateRepository {
  constructor(private readonly d: Db) {}
  async create(t: DocumentTemplate): Promise<DocumentTemplate> {
    await withEffectiveTenant(this.d, t.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('document_templates').values({
        id: t.id, organization_id: t.organizationId, code: t.code, name: t.name,
        is_active: t.isActive, created_at: t.createdAt,
      } as never).execute();
    });
    return t;
  }
  async findById(org: string, id: string): Promise<DocumentTemplate | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('document_templates').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toTemplate(row as Row);
  }
  async findByCode(org: string, code: string): Promise<DocumentTemplate | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('document_templates').selectAll().where('code', '=', code).executeTakeFirst(),
    );
    return row === undefined ? null : toTemplate(row as Row);
  }
  async list(org: string): Promise<DocumentTemplate[]> {
    const rows = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('document_templates').selectAll().orderBy('created_at', 'asc').execute(),
    );
    return rows.map((r) => toTemplate(r as Row));
  }
}

export class KyselyTemplateVersionRepository implements VersionRepository {
  constructor(private readonly d: Db) {}
  async create(v: TemplateVersion): Promise<TemplateVersion> {
    await withEffectiveTenant(this.d, v.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('document_template_versions').values({
        id: v.id, organization_id: v.organizationId, template_id: v.templateId, version: v.version,
        schema: v.schema, effective_from: v.effectiveFrom, effective_to: v.effectiveTo, created_at: v.createdAt,
      } as never).execute();
    });
    return v;
  }
  async listByTemplate(org: string, templateId: string): Promise<TemplateVersion[]> {
    const rows = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('document_template_versions').selectAll()
        .where('template_id', '=', templateId).orderBy('version', 'asc').execute(),
    );
    return rows.map((r) => toVersion(r as Row));
  }
  async activeAt(org: string, templateId: string, at: Date): Promise<TemplateVersion | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('document_template_versions').selectAll()
        .where('template_id', '=', templateId)
        .where('effective_from', '<=', at)
        .where((eb) => eb.or([eb('effective_to', 'is', null), eb('effective_to', '>', at)]))
        .orderBy('version', 'desc').executeTakeFirst(),
    );
    return row === undefined ? null : toVersion(row as Row);
  }
}

export class KyselyFileRepository implements FileRepository {
  constructor(private readonly d: Db) {}
  async create(f: StoredFile): Promise<StoredFile> {
    await withEffectiveTenant(this.d, f.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('stored_files').values({
        id: f.id, organization_id: f.organizationId, owner_type: f.ownerType, owner_id: f.ownerId,
        file_name: f.fileName, mime_type: f.mimeType, size_bytes: f.sizeBytes, storage_key: f.storageKey,
        checksum: f.checksum, template_id: f.templateId, template_version: f.templateVersion,
        idempotency_key: f.idempotencyKey, uploaded_by: f.uploadedBy, uploaded_at: f.uploadedAt,
        is_private: f.isPrivate,
      } as never).execute();
    });
    return f;
  }
  async findById(org: string, id: string): Promise<StoredFile | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('stored_files').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toFile(row as Row);
  }
  async findByChecksum(org: string, checksum: string): Promise<StoredFile | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('stored_files').selectAll().where('checksum', '=', checksum).executeTakeFirst(),
    );
    return row === undefined ? null : toFile(row as Row);
  }
  async findByIdempotencyKey(org: string, key: string): Promise<StoredFile | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('stored_files').selectAll().where('idempotency_key', '=', key).executeTakeFirst(),
    );
    return row === undefined ? null : toFile(row as Row);
  }
  async listByOwner(org: string, ownerType: string, ownerId: string): Promise<StoredFile[]> {
    const rows = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('stored_files').selectAll()
        .where('owner_type', '=', ownerType).where('owner_id', '=', ownerId).execute(),
    );
    return rows.map((r) => toFile(r as Row));
  }
  async findPublicById(id: string): Promise<StoredFile | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx) =>
      (trx as unknown as Db).selectFrom('stored_files').selectAll()
        .where('id', '=', id).where('is_private', '=', false).executeTakeFirst(),
    );
    return row === undefined ? null : toFile(row as Row);
  }
  async listPublicByOwner(ownerType: string, ownerId: string): Promise<StoredFile[]> {
    const rows = await withEffectiveTenant(this.d, null, async (trx) =>
      (trx as unknown as Db).selectFrom('stored_files').selectAll()
        .where('owner_type', '=', ownerType).where('owner_id', '=', ownerId)
        .where('is_private', '=', false).execute(),
    );
    return rows.map((r) => toFile(r as Row));
  }
}
