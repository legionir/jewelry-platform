/**
 * Parties context — use case «ایجاد طرف حساب».
 */

import { createParty } from '../domain/party.js';
import type { Party } from '../domain/party.js';
import type { PartyRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case ایجاد طرف حساب. */
export interface CreatePartyDeps {
  partyRepository: PartyRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreatePartyInput {
  organizationId: string;
  type: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  address?: string | null;
  notes?: string | null;
}

/** خروجی use case. */
export type CreatePartyOutput = Party;

/** اجرای use case ایجاد طرف حساب. */
export async function createPartyUseCase(
  deps: CreatePartyDeps,
  input: CreatePartyInput,
): Promise<CreatePartyOutput> {
  const party = createParty({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    type: input.type,
    name: input.name,
    phone: input.phone ?? null,
    email: input.email ?? null,
    nationalId: input.nationalId ?? null,
    address: input.address ?? null,
    notes: input.notes ?? null,
    createdAt: deps.clock.now(),
  });
  return deps.partyRepository.create(party);
}
