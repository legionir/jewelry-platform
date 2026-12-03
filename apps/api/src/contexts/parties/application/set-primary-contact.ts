/**
 * Parties context — use case «تعیین مخاطب اصلی» (فقط یک primary).
 */

import { setPrimaryContact } from '../domain/contact.js';
import type { Contact } from '../domain/contact.js';
import { ContactNotFoundError } from '../domain/errors.js';
import type { ContactRepository } from './ports.js';

/** وابستگی‌های use case تعیین مخاطب اصلی. */
export interface SetPrimaryContactDeps {
  contactRepository: ContactRepository;
}

/** تعیین مخاطب اصلی و غیراصلی کردن بقیه. */
export async function setPrimaryContactUseCase(
  deps: SetPrimaryContactDeps,
  partyId: string,
  contactId: string,
): Promise<Contact[]> {
  const contacts = await deps.contactRepository.findByParty(partyId);
  const target = contacts.find((c) => c.id === contactId);
  if (target === undefined) {
    throw new ContactNotFoundError(contactId);
  }
  const updated = setPrimaryContact(contacts, contactId);
  for (const c of updated) {
    await deps.contactRepository.update(c);
  }
  return updated;
}
