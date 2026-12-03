/**
 * Parties context — use case «فهرست مخاطبین طرف حساب».
 */

import type { Contact } from '../domain/contact.js';
import type { ContactRepository } from './ports.js';

/** وابستگی‌های use case فهرست مخاطبین. */
export interface ListContactsDeps {
  contactRepository: ContactRepository;
}

/** فهرست مخاطبین یک طرف حساب. */
export async function listContacts(
  deps: ListContactsDeps,
  partyId: string,
): Promise<Contact[]> {
  return deps.contactRepository.findByParty(partyId);
}
