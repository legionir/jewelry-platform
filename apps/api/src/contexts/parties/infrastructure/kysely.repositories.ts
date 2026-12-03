/**
 * Parties context — پیاده‌سازی Kysely پورت‌های repository.
 *
 * نکات امنیتی:
 * - هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود؛ همه
 *   مقادیر از طریق query builder به‌صورت پارامتر bind می‌شوند.
 * - جداول tenant-scoped فقط داخل `withTenant` اجرا می‌شوند تا RLS فعال باشد.
 *
 * NOTE: این پیاده‌سازی برای production است و در تست‌ها استفاده نمی‌شود.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import type { Party, PartyType } from '../domain/party.js';
import type { Contact } from '../domain/contact.js';
import type { Document } from '../domain/document.js';
import type {
  PartyRepository,
  ContactRepository,
  DocumentRepository,
} from '../application/ports.js';

/** TODO(P5.1): نگاشت ردیف parties به entity دامنه. */
function toParty(row: {
  id: string;
  organization_id: string;
  type: PartyType;
  name: string;
  phone: string | null;
  email: string | null;
  national_id: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}): Party {
  return {
    id: row.id,
    organizationId: row.organization_id,
    type: row.type,
    name: row.name,
    phone: row.phone,
    email: row.email,
    nationalId: row.national_id,
    address: row.address,
    notes: row.notes,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** repository طرف‌های حساب روی Kysely (جدول parties — tenant-scoped). */
export class KyselyPartyRepository implements PartyRepository {
  constructor(private readonly db: Kysely<Database>, private readonly organizationId: string) {}

  async findById(id: string): Promise<Party | null> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      const row = await tx
        .selectFrom('parties')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? toParty(row) : null;
    });
  }

  async findByOrganization(organizationId: string, type?: PartyType): Promise<Party[]> {
    return withTenant(this.db, organizationId, async (tx) => {
      let query = tx.selectFrom('parties').selectAll();
      if (type !== undefined) {
        query = query.where('type', '=', type);
      }
      const rows = await query.execute();
      return rows.map(toParty);
    });
  }

  async create(party: Party): Promise<Party> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      await tx
        .insertInto('parties')
        .values({
          id: party.id,
          organization_id: party.organizationId,
          type: party.type,
          name: party.name,
          phone: party.phone,
          email: party.email,
          national_id: party.nationalId,
          address: party.address,
          notes: party.notes,
          is_active: party.isActive,
          created_at: party.createdAt,
          updated_at: party.updatedAt,
        })
        .execute();
      return party;
    });
  }

  async update(party: Party): Promise<Party> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      await tx
        .updateTable('parties')
        .set({
          name: party.name,
          phone: party.phone,
          email: party.email,
          national_id: party.nationalId,
          address: party.address,
          notes: party.notes,
          is_active: party.isActive,
          updated_at: party.updatedAt,
        })
        .where('id', '=', party.id)
        .execute();
      return party;
    });
  }
}

/** TODO(P5.1): repository مخاطبین روی Kysely (جدول contacts). */
export class KyselyContactRepository implements ContactRepository {
  constructor(private readonly db: Kysely<Database>, private readonly organizationId: string) {}

  async findById(id: string): Promise<Contact | null> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      const row = await tx
        .selectFrom('contacts')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? toContact(row) : null;
    });
  }

  async findByParty(partyId: string): Promise<Contact[]> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      const rows = await tx
        .selectFrom('contacts')
        .selectAll()
        .where('party_id', '=', partyId)
        .execute();
      return rows.map(toContact);
    });
  }

  async create(contact: Contact): Promise<Contact> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      await tx
        .insertInto('contacts')
        .values({
          id: contact.id,
          party_id: contact.partyId,
          label: contact.label,
          phone: contact.phone,
          email: contact.email,
          is_primary: contact.isPrimary,
          created_at: contact.createdAt,
        })
        .execute();
      return contact;
    });
  }

  async update(contact: Contact): Promise<Contact> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      await tx
        .updateTable('contacts')
        .set({
          label: contact.label,
          phone: contact.phone,
          email: contact.email,
          is_primary: contact.isPrimary,
        })
        .where('id', '=', contact.id)
        .execute();
      return contact;
    });
  }

  async delete(id: string): Promise<void> {
    await withTenant(this.db, this.organizationId, async (tx) => {
      await tx.deleteFrom('contacts').where('id', '=', id).execute();
    });
  }
}

function toContact(row: {
  id: string;
  party_id: string;
  label: string;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
  created_at: Date;
}): Contact {
  return {
    id: row.id,
    partyId: row.party_id,
    label: row.label,
    phone: row.phone,
    email: row.email,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
  };
}

/** TODO(P5.1): repository اسناد روی Kysely (جدول documents). */
export class KyselyDocumentRepository implements DocumentRepository {
  constructor(private readonly db: Kysely<Database>, private readonly organizationId: string) {}

  async findById(id: string): Promise<Document | null> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      const row = await tx
        .selectFrom('documents')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? toDocument(row) : null;
    });
  }

  async findByOwner(
    organizationId: string,
    ownerType: Document['ownerType'],
    ownerId: string,
  ): Promise<Document[]> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      const rows = await tx
        .selectFrom('documents')
        .selectAll()
        .where('organization_id', '=', organizationId)
        .where('owner_type', '=', ownerType)
        .where('owner_id', '=', ownerId)
        .execute();
      return rows.map(toDocument);
    });
  }

  async findByChecksum(organizationId: string, checksum: string): Promise<Document | null> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      const row = await tx
        .selectFrom('documents')
        .selectAll()
        .where('organization_id', '=', organizationId)
        .where('checksum', '=', checksum)
        .executeTakeFirst();
      return row ? toDocument(row) : null;
    });
  }

  async create(document: Document): Promise<Document> {
    return withTenant(this.db, this.organizationId, async (tx) => {
      await tx
        .insertInto('documents')
        .values({
          id: document.id,
          organization_id: document.organizationId,
          owner_type: document.ownerType,
          owner_id: document.ownerId,
          file_name: document.fileName,
          mime_type: document.mimeType,
          size_bytes: BigInt(Math.trunc(document.sizeBytes)),
          storage_key: document.storageKey,
          checksum: document.checksum,
          uploaded_by: document.uploadedBy,
          uploaded_at: document.uploadedAt,
          is_private: document.isPrivate,
        })
        .execute();
      return document;
    });
  }

  async delete(id: string): Promise<void> {
    await withTenant(this.db, this.organizationId, async (tx) => {
      await tx.deleteFrom('documents').where('id', '=', id).execute();
    });
  }
}

function toDocument(row: {
  id: string;
  organization_id: string;
  owner_type: Document['ownerType'];
  owner_id: string;
  file_name: string;
  mime_type: Document['mimeType'];
  size_bytes: bigint | number;
  storage_key: string;
  checksum: string;
  uploaded_by: string | null;
  uploaded_at: Date;
  is_private: boolean;
}): Document {
  return {
    id: row.id,
    organizationId: row.organization_id,
    ownerType: row.owner_type,
    ownerId: row.owner_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    storageKey: row.storage_key,
    checksum: row.checksum,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
    isPrivate: row.is_private,
  };
}
