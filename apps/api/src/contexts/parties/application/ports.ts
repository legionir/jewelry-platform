/**
 * Parties context — پورت‌های repository و سرویس‌های پایه.
 *
 * لایه application فقط به این interfaceها وابسته است؛ پیاده‌سازی واقعی
 * (in-memory برای تست، Kysely برای production) در infrastructure قرار دارد.
 */

import type { Party, PartyType } from '../domain/party.js';
import type { Contact } from '../domain/contact.js';
import type { Document } from '../domain/document.js';

/** repository طرف‌های حساب. */
export interface PartyRepository {
  findById(id: string): Promise<Party | null>;
  findByOrganization(organizationId: string, type?: PartyType): Promise<Party[]>;
  create(party: Party): Promise<Party>;
  update(party: Party): Promise<Party>;
}

/** repository مخاطبین. */
export interface ContactRepository {
  findById(id: string): Promise<Contact | null>;
  findByParty(partyId: string): Promise<Contact[]>;
  create(contact: Contact): Promise<Contact>;
  update(contact: Contact): Promise<Contact>;
  delete(id: string): Promise<void>;
}

/** repository اسناد (فقط metadata). */
export interface DocumentRepository {
  findById(id: string): Promise<Document | null>;
  findByOwner(
    organizationId: string,
    ownerType: Document['ownerType'],
    ownerId: string,
  ): Promise<Document[]>;
  findByChecksum(organizationId: string, checksum: string): Promise<Document | null>;
  create(document: Document): Promise<Document>;
  delete(id: string): Promise<void>;
}

/** نتیجه ذخیره‌سازی محتوا در storage. */
export interface PutResult {
  storageKey: string;
  checksum: string;
  sizeBytes: number;
}

/**
 * قرارداد ذخیره‌سازی اسناد (S3/MinIO/local).
 * پیاده‌سازی واقعی در infrastructure قرار دارد.
 */
export interface DocumentStorage {
  put(key: string, content: Uint8Array, mimeType: string): Promise<PutResult>;
  get(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
  /** تولید URL امضاشده با انقضا. */
  signedUrl(key: string, expiresInSeconds: number): Promise<string>;
  /** اعتبارسنجی امضای URL (برای dev/local). */
  verifySignature?(url: string): Promise<boolean>;
}

/** تولید شناسه یکتا (تزریق‌شده تا تست‌ها قابل پیش‌بینی باشند). */
export interface IdGenerator {
  generate(): string;
}

/** ساعت سیستم (تزریق‌شده تا تست‌ها زمان‌محور باشند). */
export interface Clock {
  now(): Date;
}

/** پیاده‌سازی پیش‌فرض ساعت و شناسه برای production. */
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };
