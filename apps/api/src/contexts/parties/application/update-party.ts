/**
 * Parties context — use case «به‌روزرسانی طرف حساب».
 */

import { PartyNotFoundError } from '../domain/errors.js';
import { validateNationalId } from '../domain/party.js';
import type { Party } from '../domain/party.js';
import type { PartyRepository, Clock } from './ports.js';

/** وابستگی‌های use case به‌روزرسانی طرف حساب. */
export interface UpdatePartyDeps {
  partyRepository: PartyRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface UpdatePartyInput {
  id: string;
  name?: string;
  phone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  address?: string | null;
  notes?: string | null;
}

/** به‌روزرسانی فیلدهای قابل تغییر طرف حساب. */
export async function updateParty(
  deps: UpdatePartyDeps,
  input: UpdatePartyInput,
): Promise<Party> {
  const existing = await deps.partyRepository.findById(input.id);
  if (existing === null) {
    throw new PartyNotFoundError(input.id);
  }
  const nationalId =
    input.nationalId !== undefined
      ? validateNationalId(input.nationalId)
      : existing.nationalId;
  const updated: Party = {
    ...existing,
    name: input.name?.trim() || existing.name,
    phone: input.phone !== undefined ? input.phone?.trim() || null : existing.phone,
    email: input.email !== undefined ? input.email?.trim() || null : existing.email,
    nationalId,
    address: input.address !== undefined ? input.address?.trim() || null : existing.address,
    notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
    updatedAt: deps.clock.now(),
  };
  return deps.partyRepository.update(updated);
}
