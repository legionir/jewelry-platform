/**
 * Parties context — use case «افزودن مخاطب به طرف حساب».
 */

import { createContact } from '../domain/contact.js';
import type { Contact } from '../domain/contact.js';
import { PartyNotFoundError } from '../domain/errors.js';
import type { PartyRepository, ContactRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case افزودن مخاطب. */
export interface AddContactDeps {
  partyRepository: PartyRepository;
  contactRepository: ContactRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface AddContactInput {
  partyId: string;
  label: string;
  phone?: string | null;
  email?: string | null;
  isPrimary?: boolean;
}

/** افزودن مخاطب به طرف حساب. */
export async function addContact(
  deps: AddContactDeps,
  input: AddContactInput,
): Promise<Contact> {
  const party = await deps.partyRepository.findById(input.partyId);
  if (party === null) {
    throw new PartyNotFoundError(input.partyId);
  }
  const contact = createContact({
    id: deps.idGenerator.generate(),
    partyId: input.partyId,
    label: input.label,
    phone: input.phone ?? null,
    email: input.email ?? null,
    isPrimary: input.isPrimary ?? false,
    createdAt: deps.clock.now(),
  });
  const saved = await deps.contactRepository.create(contact);
  // اگر مخاطب جدید primary است، بقیه را غیراصلی کن.
  if (saved.isPrimary) {
    const existing = await deps.contactRepository.findByParty(input.partyId);
    for (const c of existing) {
      if (c.id !== saved.id && c.isPrimary) {
        await deps.contactRepository.update({ ...c, isPrimary: false });
      }
    }
  }
  return saved;
}
