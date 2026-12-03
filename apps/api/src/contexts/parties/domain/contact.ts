/**
 * Parties context — موجودیت «مخاطب» (Contact) برای یک طرف حساب.
 */

import { ContactNotFoundError } from './errors.js';

/** موجودیت مخاطب. */
export interface Contact {
  readonly id: string;
  readonly partyId: string;
  /** برچسب نقش مخاطب، مثلاً «مدیر فروش». */
  label: string;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
  readonly createdAt: Date;
}

/** ورودی ساخت مخاطب. */
export interface CreateContactInput {
  id: string;
  partyId: string;
  label: string;
  phone?: string | null;
  email?: string | null;
  isPrimary?: boolean;
  createdAt: Date;
}

/** ساخت مخاطب با اعتبارسنجی. */
export function createContact(input: CreateContactInput): Contact {
  const label = input.label.trim();
  if (label.length < 2 || label.length > 100) {
    throw new ContactNotFoundError(`برچسب مخاطب نامعتبر است: ${input.label}`);
  }
  return {
    id: input.id,
    partyId: input.partyId,
    label,
    phone: input.phone?.trim() || null,
    email: input.email?.trim() || null,
    isPrimary: input.isPrimary ?? false,
    createdAt: input.createdAt,
  };
}

/**
 * تعیین مخاطب اصلی: فقط یک مخاطب می‌تواند primary باشد.
 * مخاطب هدف باید به همان party تعلق داشته باشد.
 */
export function setPrimaryContact(
  contacts: readonly Contact[],
  contactId: string,
): Contact[] {
  const target = contacts.find((c) => c.id === contactId);
  if (target === undefined) {
    throw new ContactNotFoundError(contactId);
  }
  return contacts.map((c) => ({ ...c, isPrimary: c.id === contactId }));
}
