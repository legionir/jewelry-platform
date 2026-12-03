/**
 * Parties context — پیاده‌سازی in-memory پورت‌های repository و storage.
 *
 * برای تست‌های واحد (بدون PostgreSQL و S3 واقعی) استفاده می‌شود.
 */

import { createHash } from 'node:crypto';
import type { Party, PartyType } from '../domain/party.js';
import type { Contact } from '../domain/contact.js';
import type { Document } from '../domain/document.js';
import type {
  PartyRepository,
  ContactRepository,
  DocumentRepository,
  DocumentStorage,
  PutResult,
} from '../application/ports.js';

/** repository طرف‌های حساب در حافظه. */
export class InMemoryPartyRepository implements PartyRepository {
  private readonly parties = new Map<string, Party>();

  async findById(id: string): Promise<Party | null> {
    return this.parties.get(id) ?? null;
  }

  async findByOrganization(organizationId: string, type?: PartyType): Promise<Party[]> {
    return Array.from(this.parties.values()).filter(
      (p) =>
        p.organizationId === organizationId &&
        (type === undefined || p.type === type),
    );
  }

  async create(party: Party): Promise<Party> {
    if (this.parties.has(party.id)) {
      throw new Error(`طرف حساب با شناسه ${party.id} قبلاً وجود دارد.`);
    }
    this.parties.set(party.id, party);
    return party;
  }

  async update(party: Party): Promise<Party> {
    if (!this.parties.has(party.id)) {
      throw new Error(`طرف حساب با شناسه ${party.id} یافت نشد.`);
    }
    this.parties.set(party.id, party);
    return party;
  }
}

/** repository مخاطبین در حافظه. */
export class InMemoryContactRepository implements ContactRepository {
  private readonly contacts = new Map<string, Contact>();

  async findById(id: string): Promise<Contact | null> {
    return this.contacts.get(id) ?? null;
  }

  async findByParty(partyId: string): Promise<Contact[]> {
    return Array.from(this.contacts.values()).filter((c) => c.partyId === partyId);
  }

  async create(contact: Contact): Promise<Contact> {
    if (this.contacts.has(contact.id)) {
      throw new Error(`مخاطب با شناسه ${contact.id} قبلاً وجود دارد.`);
    }
    this.contacts.set(contact.id, contact);
    return contact;
  }

  async update(contact: Contact): Promise<Contact> {
    if (!this.contacts.has(contact.id)) {
      throw new Error(`مخاطب با شناسه ${contact.id} یافت نشد.`);
    }
    this.contacts.set(contact.id, contact);
    return contact;
  }

  async delete(id: string): Promise<void> {
    this.contacts.delete(id);
  }
}

/** repository اسناد در حافظه (فقط metadata). */
export class InMemoryDocumentRepository implements DocumentRepository {
  private readonly documents = new Map<string, Document>();

  async findById(id: string): Promise<Document | null> {
    return this.documents.get(id) ?? null;
  }

  async findByOwner(
    organizationId: string,
    ownerType: Document['ownerType'],
    ownerId: string,
  ): Promise<Document[]> {
    return Array.from(this.documents.values()).filter(
      (d) =>
        d.organizationId === organizationId &&
        d.ownerType === ownerType &&
        d.ownerId === ownerId,
    );
  }

  async findByChecksum(organizationId: string, checksum: string): Promise<Document | null> {
    for (const d of this.documents.values()) {
      if (d.organizationId === organizationId && d.checksum === checksum) {
        return d;
      }
    }
    return null;
  }

  async create(document: Document): Promise<Document> {
    if (this.documents.has(document.id)) {
      throw new Error(`سند با شناسه ${document.id} قبلاً وجود دارد.`);
    }
    this.documents.set(document.id, document);
    return document;
  }

  async delete(id: string): Promise<void> {
    this.documents.delete(id);
  }
}

/** storage اسناد در حافظه با signed URL ساختگی (token + expiry). */
export class InMemoryDocumentStorage implements DocumentStorage {
  private readonly objects = new Map<string, { content: Uint8Array; mimeType: string }>();
  private readonly tokens = new Map<string, { key: string; expiresAt: number }>();

  async put(key: string, content: Uint8Array, mimeType: string): Promise<PutResult> {
    this.objects.set(key, { content, mimeType });
    const checksum = createHash('sha256').update(content).digest('hex');
    return { storageKey: key, checksum, sizeBytes: content.byteLength };
  }

  async get(key: string): Promise<Uint8Array> {
    const obj = this.objects.get(key);
    if (obj === undefined) {
      throw new Error(`محتوایی برای کلید ${key} یافت نشد.`);
    }
    return obj.content;
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }

  async signedUrl(key: string, expiresInSeconds: number): Promise<string> {
    const token = `tok_${Math.random().toString(36).slice(2)}`;
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    this.tokens.set(token, { key, expiresAt });
    return `https://storage.example.com/${key}?token=${token}&expires=${expiresAt}`;
  }

  /** بررسی انقضای توکن (برای تست‌ها). */
  isTokenExpired(token: string, now = Date.now()): boolean {
    const entry = this.tokens.get(token);
    if (entry === undefined) return true;
    return now > entry.expiresAt;
  }
}
